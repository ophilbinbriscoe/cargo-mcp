import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {startJob,jobStatus,cancelJob,resumeJob} from '../src/jobs.mjs';import {runJob} from '../src/job-worker.mjs';import {atomic,jsonRead,lock} from '../src/storage.mjs';
async function setup(){const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-jobs-'));const manifest=path.join(dir,'input.json');await atomic(manifest,{version:1,siteId:'test',pages:[{id:'home',fields:[{id:'body',type:'text',value:'Private source content'}]}]});return {dir,manifest,config:{mode:'fixture',siteId:'test',profile:'test',workspaceRoot:dir,localRoot:dir,profileDir:path.join(dir,'profile')},input:{requestKey:'stable',operation:'reconcile',manifest},close:()=>rm(dir,{recursive:true,force:true})};}
const noLaunch={launchWorker:async()=>0};
test('an independently installed worker executes snapshots outside the source workspace',async()=>{
 const x=await setup();try{
  const workspace=path.join(x.dir,'inputs'),localRoot=path.join(x.dir,'installation','.local');await mkdir(workspace);
  const original=path.join(workspace,'image.svg');await writeFile(original,'<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const input=path.join(workspace,'input.json');await atomic(input,{version:1,siteId:'test',pages:[{id:'home',fields:[{id:'image',type:'image',value:{path:'image.svg',alt:'Original'}}]}]});
  const config={...x.config,workspaceRoot:workspace,localRoot,profileDir:path.join(localRoot,'profile')};
  const started=await startJob(config,{...x.input,manifest:input},noLaunch),dir=path.join(localRoot,'jobs',started.jobId);
  await rm(workspace,{recursive:true});
  await runJob(dir,{execute:async(worker,file)=>{
   assert.equal(worker.workspaceRoot,dir);assert.equal(worker.localRoot,localRoot);assert.equal(worker.profileDir,config.profileDir);
   const {loadManifest,confined}=await import('../src/model.mjs');const manifest=await loadManifest(worker.workspaceRoot,file);
   assert.equal(manifest.pages[0].fields[0].value.alt,'Original');assert.match(await readFile(manifest.pages[0].fields[0].uploadPath,'utf8'),/^<svg/);
   await assert.rejects(confined(worker.workspaceRoot,path.join(x.dir,'input.json')),/outside/);
   return {status:'ok'};
  }});
  assert.equal((await jobStatus(config,started.jobId)).status,'succeeded');
 }finally{await x.close();}
});
test('job snapshots inputs, stable key deduplicates, mismatched reuse refuses and status stays bounded',async()=>{const x=await setup();try{
 const r=await startJob(x.config,x.input,noLaunch);assert.equal(r.status,'queued');assert.ok(JSON.stringify(r).length<600);assert.equal((await startJob(x.config,x.input,noLaunch)).jobId,r.jobId);
 const input=JSON.parse(await readFile(x.manifest));input.pages[0].fields[0].value='Later edit';await atomic(x.manifest,input);await assert.rejects(startJob(x.config,x.input,noLaunch),/different content/);
 assert.equal((await jsonRead(path.join(x.dir,'jobs',r.jobId,'manifest.json'))).pages[0].fields[0].value,'Private source content');assert.ok(!JSON.stringify(await jobStatus(x.config,r.jobId)).includes('Private source'));
 await assert.rejects(jobStatus({...x.config,siteId:'other'},r.jobId),/not found/);
 }finally{await x.close();}});
test('cooperative cancellation stops at checkpoint, retains snapshots and releases worker/profile locks',async()=>{const x=await setup();try{
 const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);let mutations=0;
 await runJob(dir,{execute:async(config,file,operation,control)=>{const release=await lock(config.profileDir);try{await control.checkpoint({phase:'before'});mutations++;await cancelJob(x.config,r.jobId);await control.checkpoint({phase:'after'});mutations++;return {status:'ok'};}finally{await release();}}});
 const status=await jobStatus(x.config,r.jobId);assert.equal(status.status,'cancelled');assert.equal(mutations,1);assert.equal(status.progress.phase,'after');assert.equal(await jsonRead(path.join(dir,'worker','operation.lock')),undefined);assert.equal(await jsonRead(path.join(x.config.profileDir,'operation.lock')),undefined);
 const resumed=await resumeJob(x.config,r.jobId,noLaunch);assert.equal(resumed.status,'queued');await runJob(dir,{execute:async(c,f,o,control)=>{await control.checkpoint({phase:'done'});return {status:'ok',updated:0};}});assert.equal((await jobStatus(x.config,r.jobId)).status,'succeeded');
 }finally{await x.close();}});
test('crashed workers are reported interrupted; resume never clears a browser lock',async()=>{const x=await setup();try{
 const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);const job=await jsonRead(path.join(dir,'job.json'));job.status='running';job.pid=2147483647;await atomic(path.join(dir,'job.json'),job);await atomic(path.join(dir,'worker','operation.lock'),{pid:2147483647});
 assert.equal((await jobStatus(x.config,r.jobId)).status,'interrupted');const release=await lock(x.config.profileDir);await assert.rejects(resumeJob(x.config,r.jobId,noLaunch),/Profile remains locked/);assert.ok(await jsonRead(path.join(x.config.profileDir,'operation.lock')));await release();
 const resumed=await resumeJob(x.config,r.jobId,noLaunch);assert.equal(resumed.status,'queued');assert.equal(await jsonRead(path.join(dir,'worker','operation.lock')),undefined);
 }finally{await x.close();}});
test('failed worker is durable and resumable; live worker ownership prevents unsafe resume',async()=>{const x=await setup();try{
 const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);await runJob(dir,{execute:async()=>{throw new Error('Deliberate driver failure');}});assert.equal((await jobStatus(x.config,r.jobId)).status,'failed');
 await atomic(path.join(dir,'worker','operation.lock'),{pid:process.pid});await assert.rejects(resumeJob(x.config,r.jobId,noLaunch),/still alive/);
 }finally{await x.close();}});
test('native actions jobs cancel between committed actions and resume without repeating prior writes',async()=>{
 const x=await setup();x.config.mode='cargo';x.config.nativeTarget='draft';x.input.operation='actions-apply';
 const data={version:1,siteId:'test',actions:[{key:'first',action:'pages.rename',target:{pageId:'P1'},expected:'Old',value:'First'},{key:'second',action:'pages.rename',target:{pageId:'P2'},expected:'Old',value:'Second'}]};await atomic(x.manifest,data);
 const remote={P1:'Old',P2:'Old'},writes=[];let requestCancel=true;
 try{const started=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',started.jobId);const {runActions}=await import('../src/actions.mjs');
  const execute=async(config,file,operation,control)=>{assert.equal(operation,'actions-apply');const driver={site:{id:'123'},actions:0,open:async()=>{},close:async()=>{},read:async op=>remote[op.target.pageId],write:async function(op,value){this.actions++;remote[op.target.pageId]=value;writes.push(op.target.pageId);if(requestCancel){requestCancel=false;await cancelJob(x.config,started.jobId);}return value;}};return runActions(config,file,{driver,control});};
  await runJob(dir,{execute});assert.equal((await jobStatus(x.config,started.jobId)).status,'cancelled');assert.deepEqual(writes,['P1']);assert.equal(remote.P2,'Old');
  await resumeJob(x.config,started.jobId,noLaunch);await runJob(dir,{execute});assert.equal((await jobStatus(x.config,started.jobId)).status,'succeeded');assert.deepEqual(writes,['P1','P2']);
 }finally{await x.close();}
});
test('image jobs snapshot validated bytes and rewrite only the staged manifest asset path',async()=>{const x=await setup();try{
 const image=path.join(x.dir,'asset.svg');await writeFile(image,'<svg xmlns="http://www.w3.org/2000/svg"></svg>');await atomic(x.manifest,{version:1,siteId:'test',pages:[{id:'home',fields:[{id:'image',type:'image',value:{path:image,alt:'Approved asset'}}]}]});
 const r=await startJob(x.config,x.input,noLaunch),staged=await jsonRead(path.join(x.dir,'jobs',r.jobId,'manifest.json')),field=staged.pages[0].fields[0];assert.equal(field.uploadPath,undefined);assert.notEqual(field.value.path,image);assert.equal(await readFile(field.value.path,'utf8'),await readFile(image,'utf8'));await writeFile(image,'Changed source');assert.notEqual(await readFile(field.value.path,'utf8'),await readFile(image,'utf8'));assert.equal((await jsonRead(x.manifest)).pages[0].fields[0].value.path,image);
 }finally{await x.close();}});

test('pending remote observations retry locally with durable waiting state and released profile lock',async()=>{
 const x=await setup();try{const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);let calls=0,waits=0;
 await runJob(dir,{retry:{maxAttempts:3,initialDelayMs:20,maxDelayMs:100},execute:async(config)=>{
  const release=await lock(config.profileDir);try{calls++;return calls<3?{status:'pending',retryable:true,phase:'awaiting_confirmation',browserWrites:0}:{status:'ok',browserWrites:0};}finally{await release();}
 },sleep:async ms=>{waits++;assert.ok(ms>0);const status=await jobStatus(x.config,r.jobId);assert.equal(status.status,'waiting');assert.ok(status.nextAttemptAt);assert.equal(await jsonRead(path.join(x.config.profileDir,'operation.lock')),undefined);assert.equal((await resumeJob(x.config,r.jobId,noLaunch)).status,'waiting');}});
 assert.equal(calls,3);assert.equal(waits,2);const status=await jobStatus(x.config,r.jobId);assert.equal(status.status,'succeeded');assert.equal(status.attempts,3);assert.equal(status.nextAttemptAt,undefined);
 }finally{await x.close();}
});
test('remote retry budget defers without losing snapshots; explicit resume retries and succeeds',async()=>{
 const x=await setup();try{const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);
 await runJob(dir,{retry:{maxAttempts:2,initialDelayMs:1,maxDelayMs:1},sleep:async()=>{},execute:async()=>({status:'pending',retryable:true})});
 assert.equal((await jobStatus(x.config,r.jobId)).status,'deferred');await rm(x.manifest);
 await resumeJob(x.config,r.jobId,noLaunch);await runJob(dir,{execute:async(c,f)=>{assert.ok(await readFile(f));return {status:'ok'};}});
 assert.equal((await jobStatus(x.config,r.jobId)).status,'succeeded');
 }finally{await x.close();}
});
test('cancel during remote backoff prevents another attempt; ambiguous mutation is never retried',async()=>{
 const x=await setup();try{const r=await startJob(x.config,x.input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);let calls=0;
 await runJob(dir,{retry:{maxAttempts:3,initialDelayMs:2000,maxDelayMs:2000},execute:async()=>{calls++;return {status:'pending',retryable:true};},sleep:async()=>{await cancelJob(x.config,r.jobId);}});
 assert.equal(calls,1);assert.equal((await jobStatus(x.config,r.jobId)).status,'cancelled');
 await resumeJob(x.config,r.jobId,noLaunch);await runJob(dir,{execute:async()=>{calls++;return {status:'blocked',phase:'needs_review',retryable:false,message:'Unknown submitted identity'};},sleep:async()=>assert.fail('No backoff for ambiguous writes')});
 assert.equal(calls,2);assert.equal((await jobStatus(x.config,r.jobId)).status,'failed');
 }finally{await x.close();}
});
test('native creation jobs snapshot validated requests and do not require a preexisting site for site creation',async()=>{
 const x=await setup();try{const config={...x.config,mode:'cargo'},input={...x.input,operation:'create-site'};
 await atomic(x.manifest,{version:1,siteId:'test',request:{requestKey:'new-draft'}});
 const r=await startJob(config,input,noLaunch),dir=path.join(x.dir,'jobs',r.jobId);
 await runJob(dir,{execute:async(c,f,operation)=>{assert.equal(operation,'create-site');assert.equal((await jsonRead(f)).request.requestKey,'new-draft');return {status:'ok'};}});
 assert.equal((await jobStatus(config,r.jobId)).status,'succeeded');
 await atomic(x.manifest,{version:1,siteId:'test',request:{requestKey:'bad',publish:true}});await assert.rejects(startJob(config,{...input,requestKey:'bad'},noLaunch));
 await atomic(x.manifest,{version:1,siteId:'test',request:{requestKey:'page',title:'Page'}});await assert.rejects(startJob(config,{...input,operation:'create-page',requestKey:'page'},noLaunch),/nativeTarget/);
 }finally{await x.close();}
});
