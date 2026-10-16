import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {startJob} from '../src/jobs.mjs';import {runWorkflow,loadWorkflow} from '../src/workflow.mjs';import {atomic,jsonRead} from '../src/storage.mjs';
import {runJob} from '../src/job-worker.mjs';
import {jobStatus} from '../src/jobs.mjs';
import {loadConfig,projectRoot} from '../src/config.mjs';
test('shipped native workflows resolve entirely within a standalone package',async()=>{
 const config=await loadConfig(path.join(projectRoot,'examples/native-text.config.json'));
 assert.equal(config.workspaceRoot,path.resolve(projectRoot));
 for(const name of ['workflow','rich-workflow','gallery-workflow','font-workflow','video-workflow']){
  const workflow=await loadWorkflow(config,`examples/${name}.json`);assert.equal(workflow.siteId,config.siteId);
  for(const image of workflow.stages.media?.images??[])assert.ok(image.uploadPath.startsWith(path.resolve(projectRoot)+path.sep));
 }
});
async function setup(){const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-workflow-')),config={mode:'cargo',nativeTarget:'draft',siteId:'test',profile:'test',workspaceRoot:dir,localRoot:dir,profileDir:path.join(dir,'profile')};
 const composition=path.join(dir,'composition.json'),media=path.join(dir,'media.json'),actions=path.join(dir,'actions.json'),file=path.join(dir,'workflow.json'),image=path.join(dir,'photo.svg');await writeFile(image,'<svg xmlns="http://www.w3.org/2000/svg"></svg>');
 await atomic(composition,{version:1,siteId:'test',pages:[{key:'home',title:'Home',columns:{left:'',right:'Hello'},mediaSlots:['left']}]});await atomic(media,{version:1,siteId:'test',images:[{key:'hero',path:image,target:{pageKey:'home',slot:'0'}}]});await atomic(actions,{version:1,siteId:'test',actions:[{key:'rename',action:'pages.tags',target:{pageKey:'home'},expected:[],value:['welcome']}]});await atomic(file,{version:1,siteId:'test',composition,media,actions});return {dir,config,file,image,composition,media,actions,close:()=>rm(dir,{recursive:true,force:true})};}
test('all workflow stages survive removal of a separate source workspace',async()=>{
 const x=await setup(),cache=await mkdtemp(path.join(os.tmpdir(),'cargo-independent-cache-'));try{
  const config={...x.config,localRoot:cache,profileDir:path.join(cache,'profile')};
  const font=path.join(x.dir,'fixture.woff'),fonts=path.join(x.dir,'fonts.json'),document=path.join(x.dir,'document.txt'),files=path.join(x.dir,'files.json');
  await writeFile(font,await readFile(path.join(projectRoot,'test/fixtures/mcp-fixture.woff')));await writeFile(document,'Original document');
  await atomic(fonts,{version:1,siteId:'test',fonts:[{key:'original-font',path:font}]});await atomic(files,{version:1,siteId:'test',files:[{key:'document',path:document}]});
  await atomic(x.file,{...await jsonRead(x.file),fonts,files});
  const started=await startJob(config,{requestKey:'independent',operation:'workflow',manifest:x.file},{launchWorker:async()=>0}),dir=path.join(cache,'jobs',started.jobId);
  await x.close();const order=[];
  await runJob(dir,{execute:async(worker,file)=>runWorkflow(worker,file,{execute:async(stage,manifest)=>{
   assert.ok(manifest.startsWith(dir+path.sep));order.push(stage);return {status:'ok'};
  }})});
  assert.deepEqual(order,['composition','fonts','files','media','actions']);assert.equal((await jobStatus(config,started.jobId)).status,'succeeded');
 }finally{await x.close();await rm(cache,{recursive:true,force:true});}
});
test('workflow job snapshots all stages and asset bytes, preserves page keys and runs in order',async()=>{const x=await setup();try{
 const started=await startJob(x.config,{requestKey:'assembly',operation:'workflow',manifest:x.file},{launchWorker:async()=>0});const file=path.join(x.dir,'jobs',started.jobId,'manifest.json'),spec=await jsonRead(file),media=await jsonRead(spec.media);assert.notEqual(media.images[0].path,x.image);assert.equal(media.images[0].uploadPath,undefined);assert.equal(media.images[0].target.pageKey,'home');await writeFile(x.image,'changed');await writeFile(x.composition,'invalid');assert.match(await readFile(media.images[0].path,'utf8'),/^<svg/);
 const calls=[];const result=await runWorkflow(x.config,file,{execute:async(name)=>{calls.push(name);return {status:'ok',browserWrites:1};}});assert.deepEqual(calls,['composition','media','actions']);assert.equal(result.completed,3);assert.equal(result.browserWrites,3);assert.ok(JSON.stringify(result).length<1000);
 }finally{await x.close();}});
test('workflow validates all stages and media reservations before mutation and stops at conflicts',async()=>{const x=await setup();try{
 const doc=await jsonRead(x.composition);delete doc.pages[0].mediaSlots;await atomic(x.composition,doc);await assert.rejects(loadWorkflow(x.config,x.file),/not reserved/);doc.pages[0].mediaSlots=['left'];await atomic(x.composition,doc);
 const calls=[];const r=await runWorkflow(x.config,x.file,{execute:async name=>{calls.push(name);return {status:'ok',preserved:1};}});assert.equal(r.status,'conflict');assert.deepEqual(calls,['composition']);
 await atomic(x.actions,{version:1,siteId:'test',actions:[{key:'title',action:'pages.rename',target:{pageKey:'home'},expected:'Home',value:'Conflicting title'}]});await assert.rejects(loadWorkflow(x.config,x.file),/composition-owned/);
 await atomic(x.actions,{version:1,siteId:'test',actions:[{key:'bad',action:'unknown'}]});await assert.rejects(runWorkflow(x.config,x.file,{execute:async()=>assert.fail('No mutation allowed')}),/Unsupported/);
 }finally{await x.close();}});
test('media-import job snapshots immutable upload bytes',async()=>{const x=await setup();try{const r=await startJob(x.config,{requestKey:'media',operation:'media-import',manifest:x.media},{launchWorker:async()=>0});const spec=await jsonRead(path.join(x.dir,'jobs',r.jobId,'manifest.json'));assert.notEqual(spec.images[0].path,x.image);assert.equal(spec.images[0].sha256,undefined);assert.equal(await readFile(spec.images[0].path,'utf8'),await readFile(x.image,'utf8'));}finally{await x.close();}});

test('file jobs snapshot bytes and workflows validate files before any stage runs',async()=>{const x=await setup();try{
 const source=path.join(x.dir,'document.txt'),files=path.join(x.dir,'files.json');await writeFile(source,'Original generic document');await atomic(files,{version:1,siteId:'test',files:[{key:'document',path:source}]});
 const descriptor=await jsonRead(x.file);descriptor.files=files;await atomic(x.file,descriptor);
 for(const operation of ['files-import','workflow']){
  const started=await startJob(x.config,{requestKey:'files-'+operation,operation,manifest:operation==='workflow'?x.file:files},{launchWorker:async()=>0});const snapshot=path.join(x.dir,'jobs',started.jobId,'manifest.json');let data=await jsonRead(snapshot);if(operation==='workflow')data=await jsonRead(data.files);
  assert.notEqual(data.files[0].path,source);assert.equal(data.files[0].sha256,undefined);assert.equal(await readFile(data.files[0].path,'utf8'),'Original generic document');
  if(operation==='workflow'){const calls=[];const out=await runWorkflow(x.config,snapshot,{execute:async stage=>{calls.push(stage);return {status:'ok',browserWrites:1};}});assert.deepEqual(calls,['composition','files','media','actions']);assert.equal(out.completed,4);assert.equal(out.browserWrites,4);}
 }
 await writeFile(source,'Modified document');await atomic(files,{version:1,siteId:'test',files:[{key:'document',path:'missing.txt'}]});await assert.rejects(runWorkflow(x.config,x.file,{execute:async()=>assert.fail('No stage may run before file preflight')}),/ENOENT/);
 }finally{await x.close();}});

test('workflow validates widget ownership before any browser mutation',async()=>{const x=await setup();try{const doc=await jsonRead(x.composition);await atomic(x.actions,{version:1,siteId:'test',actions:[{key:'clock',action:'clock.create',target:{pageKey:'home',slot:'1'},expected:null,value:{timezone:null,format:'{hour}:{minute}',twentyFourHour:true,padHour:true}}]});await assert.rejects(loadWorkflow(x.config,x.file),/not reserved/);doc.pages[0].columns.right='';doc.pages[0].widgetSlots={right:'marquee'};await atomic(x.composition,doc);await assert.rejects(loadWorkflow(x.config,x.file),/not reserved/);doc.pages[0].widgetSlots.right='clock';await atomic(x.composition,doc);assert.equal((await loadWorkflow(x.config,x.file)).stages.actions.actions.length,1);}finally{await x.close();}});

test('upload-only jobs preserve library placement and page keys without media slot reservations',async()=>{const x=await setup();try{const composition=await jsonRead(x.composition);delete composition.pages[0].mediaSlots;composition.pages[0].columns.left='Client content';await atomic(x.composition,composition);const media=await jsonRead(x.media);media.images[0].placement='library';media.images[0].target={pageKey:'home'};await atomic(x.media,media);const workflow=await loadWorkflow(x.config,x.file);assert.equal(workflow.stages.media.images[0].placement,'library');for(const operation of ['workflow','media-import']){const r=await startJob(x.config,{requestKey:'library-'+operation,operation,manifest:operation==='workflow'?x.file:x.media},{launchWorker:async()=>0});let spec=await jsonRead(path.join(x.dir,'jobs',r.jobId,'manifest.json'));if(operation==='workflow')spec=await jsonRead(spec.media);assert.equal(spec.images[0].placement,'library');assert.deepEqual(spec.images[0].target,{pageKey:'home'});assert.equal(await readFile(spec.images[0].path,'utf8'),await readFile(x.image,'utf8'));}}finally{await x.close();}});

test('font jobs preserve WOFF bytes and workflow registration precedes typed actions',async()=>{const x=await setup();try{
 const font=path.join(x.dir,'font.woff'),manifest=path.join(x.dir,'fonts.json');const bytes=await readFile(path.join(projectRoot,'test/fixtures/mcp-fixture.woff'));await writeFile(font,bytes);await atomic(manifest,{version:1,siteId:'test',fonts:[{key:'font',path:font}]});const descriptor=await jsonRead(x.file);descriptor.fonts=manifest;await atomic(x.file,descriptor);
 for(const operation of ['fonts-import','workflow']){const started=await startJob(x.config,{requestKey:operation,operation,manifest:operation==='workflow'?x.file:manifest},{launchWorker:async()=>0});const file=path.join(x.dir,'jobs',started.jobId,'manifest.json');let snapshot=await jsonRead(file);if(operation==='workflow')snapshot=await jsonRead(snapshot.fonts);assert.notEqual(snapshot.fonts[0].path,font);assert.deepEqual(await readFile(snapshot.fonts[0].path),bytes);assert.equal(snapshot.fonts[0].metadata,undefined);if(operation==='workflow'){const stages=[];const out=await runWorkflow(x.config,file,{execute:async stage=>{stages.push(stage);return {status:'ok',browserWrites:1};}});assert.deepEqual(stages,['composition','fonts','media','actions']);assert.equal(out.completed,4);}}
 await writeFile(font,'Invalid changed font');await assert.rejects(runWorkflow(x.config,x.file,{execute:async()=>assert.fail('No mutation before font preflight')}),/WOFF/);
 }finally{await x.close();}});

test('recurring composition rejects explicit component structure and slot reservation bypass',async()=>{const x=await setup();try{for(const action of [
 {key:'extra',action:'columns.create',target:{pageKey:'home',componentId:'extra'},expected:null,value:{count:3,gutter:1}},
 {key:'rich',action:'text.rich_edit',target:{pageKey:'home',componentId:'extra',slot:'2'},value:{paragraphs:[{runs:[{text:'Original text'}]}]}}
 ]){await atomic(x.actions,{version:1,siteId:'test',actions:[action]});await assert.rejects(runWorkflow(x.config,x.file,{execute:async()=>assert.fail('No browser mutation')}),/composition-owned structure/);}}finally{await x.close();}});

test('composition media reservations cannot be bypassed with explicit component identity',async()=>{const x=await setup();try{const media=await jsonRead(x.media);media.images[0].target.componentId='other';await atomic(x.media,media);await assert.rejects(runWorkflow(x.config,x.file,{execute:async()=>assert.fail('No mutation before ownership check')}),/composition-owned structure/);}finally{await x.close();}});
