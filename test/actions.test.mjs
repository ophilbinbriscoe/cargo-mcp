import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,readFile,rm,readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseActions, runActions, actionIdentity } from '../src/actions.mjs';
import { atomic } from '../src/storage.mjs';

const op={key:'title',action:'pages.rename',target:{pageId:'F1464785199'},value:'New',expected:'Old'};
function manifest(actions=[op]){return {version:1,siteId:'test',actions};}
class Driver{constructor(remote){this.remote=remote;this.actions=0;this.site={id:'123'};}async open(){}async close(){}async read(){return this.remote.value;}async write(op,value){this.actions++;this.remote.value=value;if(this.remote.interrupt)throw new Error('simulated interrupt after save');return value;}}
async function setup(t){const root=await mkdtemp(path.join(os.tmpdir(),'cargo-actions-'));t.after(()=>rm(root,{recursive:true,force:true}));const config={mode:'cargo',nativeTarget:'test',siteId:'test',workspaceRoot:root,localRoot:root,profileDir:path.join(root,'profile'),profile:'test'};const file=path.join(root,'manifest.json');await atomic(file,manifest());return {root,config,file};}

test('video file keys resolve verified originals and retain pull references without replacing client media',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs'),stateFile=path.join(root,'files',hash({profile:config.profile,siteId:'123'})+'.json');
 const entry={phase:'verified',url:'https://freight.cargo.site/t/original/i/V123/original.mp4',name:'original.mp4',sha256:'a'.repeat(64)};
 await atomic(stateFile,{files:{clip:entry}});
 const row={key:'video',action:'video.insert',target:{pageId:'P1',componentId:'generic',slot:'2'},expected:null,value:{fileKey:'clip'}},remote={value:null};
 await atomic(file,manifest([row]));let out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.updated,1);assert.deepEqual(remote.value,{assetId:'V123'});
 out=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.deepEqual(JSON.parse(await readFile(path.join(root,out.manifest))).actions[0].value,{fileKey:'clip'});
 remote.value={assetId:'V456'};out=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.equal(out.preserved,1);assert.equal(out.browserWrites,0);assert.deepEqual(JSON.parse(await readFile(path.join(root,out.manifest))).actions[0].value,remote.value);
 for(const invalid of [{...entry,phase:'captured'},{...entry,name:'other.mp4'},{...entry,url:'https://freight.cargo.site/t/original/i/V123/original.txt',name:'original.txt'}]){
  await atomic(stateFile,{files:{clip:invalid}});out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.status,'blocked');assert.equal(out.browserWrites,0);
 }
 assert.throws(()=>parseActions(manifest([{...row,value:{fileKey:'clip',assetId:'V123'}}])),/not both/);
 assert.throws(()=>parseActions(manifest([{...row,value:{fileKey:'__proto__'}}])));
});
test('action contracts reject unsupported IDs, unknown properties and duplicate ownership before browser work',()=>{
 assert.throws(()=>parseActions(manifest([{...op,action:'publishing.publish'}])),/Unsupported/);
 assert.throws(()=>parseActions(manifest([op,op])),/Duplicate/);
 assert.throws(()=>parseActions(manifest([{...op,target:{pageId:'wrong'}}])));
 assert.throws(()=>parseActions(manifest([{key:'read',action:'sites.list',value:true}])));
 assert.throws(()=>parseActions(manifest([{...op,action:'layout.width',value:{width:30,script:'bad'}}])));
 assert.throws(()=>parseActions(manifest([{...op,action:'layout.width',value:{width:30},expected:{position:'center'}}])),/property sets/);
});
test('native actions preserve client changes across repeat, conflict and explicit pull/adoption',async t=>{
 const {config,file,root}=await setup(t),remote={value:'Old'};
 let driver=new Driver(remote),result=await runActions(config,file,{driver});assert.equal(result.updated,1);assert.equal(driver.actions,1);
 result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.unchanged,1);assert.equal(result.browserWrites,0);
 remote.value='Client';for(let i=0;i<2;i++){result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.preserved,1);assert.equal(result.browserWrites,0);}
 const before=await readFile(file,'utf8');result=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.equal(await readFile(file,'utf8'),before);const exported=path.join(root,result.manifest);assert.equal(JSON.parse(await readFile(exported)).actions[0].value,'Client');
 await atomic(file,manifest([{...op,value:'Competing'}]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.conflicts,1);assert.equal(remote.value,'Client');
 result=await runActions(config,exported,{driver:new Driver(remote)});assert.equal(result.unchanged,1);assert.equal(result.browserWrites,0);
});
test('uncertain native action resumes without duplicate mutation; conflicting unknown outcome blocks',async t=>{
 const {config,file}=await setup(t),remote={value:'Old',interrupt:true};let result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.equal(remote.value,'New');
 remote.interrupt=false;result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.recovered,1);assert.equal(result.browserWrites,0);
 await atomic(file,manifest([{...op,value:'Another'}]));remote.interrupt=true;result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');remote.value='Concurrent';remote.interrupt=false;result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.equal(result.browserWrites,0);
});
test('plan is read-only, missing first-sync preconditions conflict, lock is released on read errors',async t=>{
 const {config,file,root}=await setup(t),remote={value:'Old'};let result=await runActions(config,file,{driver:new Driver(remote),mode:'plan'});assert.equal(result.browserWrites,0);assert.equal(result.status,'ok');
 const noExpected={...op};delete noExpected.expected;await atomic(file,manifest([noExpected]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.conflicts,1);
 const broken=new Driver(remote);broken.read=async()=>{throw new Error('unknown UI');};result=await runActions(config,file,{driver:broken});assert.equal(result.status,'blocked');result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'conflict');
});
test('default layout aliases share ownership across selected pages while local scopes remain distinct',()=>{
 const width={key:'a',action:'layout.width',target:{pageId:'P1',scope:'default'},value:{width:50},expected:{width:100}};
 assert.throws(()=>parseActions(manifest([width,{...width,key:'b',target:{pageId:'P2',scope:'default'}}])),/Duplicate/);
 assert.equal(parseActions(manifest([{...width,target:{pageId:'P1',scope:'local'}},{...width,key:'b',target:{pageId:'P2',scope:'local'}}])).actions.length,2);
 assert.throws(()=>parseActions(manifest([{key:'site',action:'sites.rename',value:{name:'A'}},{key:'seo',action:'seo.title',value:{name:'B'}}])),/Duplicate/);
});
test('site title preconditions retain whitespace and still detect concurrent edits',async t=>{
 const {config,file}=await setup(t),remote={value:{name:'Template copy '}};
 const title={key:'title',action:'seo.title',value:{name:'New title'},expected:{name:'Template copy '}};
 assert.equal(parseActions(manifest([title])).actions[0].expected.name,'Template copy ');
 assert.throws(()=>parseActions(manifest([{...title,value:{name:'   '}}])));
 await atomic(file,manifest([title]));let r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.updated,1);
 r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.unchanged,1);assert.equal(r.browserWrites,0);
 remote.value={name:'New title '};r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);
 await atomic(file,manifest([{...title,action:'sites.rename',value:{name:'Another title'}}]));r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.conflicts,1);assert.equal(r.browserWrites,0);
});
test('site title aliases preserve the same common ancestor across separate manifests',async t=>{
 const {config,file}=await setup(t),remote={value:{name:'Original'}};
 await atomic(file,manifest([{key:'site',action:'sites.rename',value:{name:'Original'}}]));assert.equal((await runActions(config,file,{driver:new Driver(remote)})).unchanged,1);
 remote.value={name:'Client title'};await atomic(file,manifest([{key:'seo',action:'seo.title',value:{name:'Original'}}]));let r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.preserved,1);
 await atomic(file,manifest([{key:'seo',action:'seo.title',value:{name:'Local title'}}]));r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.conflicts,1);assert.equal(r.browserWrites,0);
});
test('changed property ownership anywhere in a batch blocks before earlier actions mutate',async t=>{
 const {config,file}=await setup(t),remote={title:'Old',width:30,position:'center'};
 class Scoped {constructor(){this.site={id:'123'};this.actions=0;}async open(){}async close(){}async read(op){return op.action==='pages.rename'?remote.title:Object.fromEntries(Object.keys(op.value).map(k=>[k,remote[k]]));}async write(op,value){this.actions++;if(op.action==='pages.rename')remote.title=value;else Object.assign(remote,value);return value;}}
 await atomic(file,manifest([{key:'width',action:'layout.width',target:{pageId:'P2'},value:{width:30}}]));assert.equal((await runActions(config,file,{driver:new Scoped()})).unchanged,1);
 await atomic(file,manifest([op,{key:'width',action:'layout.width',target:{pageId:'P2'},value:{width:40,position:'flex-start'},expected:{width:30,position:'center'}}]));const r=await runActions(config,file,{driver:new Scoped()});assert.equal(r.status,'blocked');assert.match(r.message,/property set/);assert.equal(r.browserWrites,0);assert.equal(remote.title,'Old');
});
test('legacy default-layout baseline migrates without losing client edits across page selectors',async t=>{
 const {config,file,root}=await setup(t),remote={value:{width:40}}, {hash}=await import('../src/model.mjs');
 const width={key:'width',action:'layout.width',target:{pageId:'P1',scope:'default'},value:{width:30}};
 const stateFile=path.join(root,'actions',`${hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:'123',version:1})}.json`);
 await atomic(stateFile,{version:1,fields:{[hash({action:width.action,target:width.target})]:{properties:['width'],baseline:{local:{width:30},remote:{width:30}}}}});
 await atomic(file,manifest([width]));let r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);
 await atomic(file,manifest([{...width,target:{pageId:'P2',scope:'default'}}]));r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);
});
test('legacy tree alias history migrates and divergent alias ancestors block',async t=>{const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs'),target={pageId:'S1'},base={parentId:'root',beforeId:null},remote={value:{parentId:'S2',beforeId:null}},stateFile=path.join(root,'actions',`${hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:'123',version:1})}.json`);const history={properties:['beforeId','parentId'],baseline:{local:base,remote:base}};await atomic(stateFile,{version:1,fields:{[hash({action:'sets.nest',target})]:history}});await atomic(file,manifest([{key:'position',action:'pages.move',target,value:base}]));let r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);await atomic(stateFile,{version:1,fields:{[hash({action:'sets.nest',target})]:history,[hash({action:'pages.reorder',target})]:{...history,baseline:{local:remote.value,remote:remote.value}}}});r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.status,'blocked');assert.match(r.message,/Conflicting legacy/);assert.equal(r.browserWrites,0);});

test('managed page keys resolve without an agent copying generated IDs and cannot alias duplicate ownership',async t=>{
 const {config,file,root}=await setup(t);const {hash}=await import('../src/model.mjs');const namespace=hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:config.siteId,version:1});
 await atomic(path.join(root,'compose',namespace+'.json'),{nativeSiteId:'123',pages:{about:{phase:'ready',id:'F1464785199'}}});
 await atomic(file,manifest([{...op,target:{pageKey:'about'}}]));const remote={value:'Old'},d=new Driver(remote);d.read=async row=>{assert.equal(row.target.pageId,'F1464785199');assert.equal(row.target.pageKey,undefined);return remote.value;};let result=await runActions(config,file,{driver:d});assert.equal(result.updated,1);
 await atomic(file,manifest([{...op,key:'by-key',target:{pageKey:'about'}},op]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.equal(result.browserWrites,0);
 await atomic(path.join(root,'compose',namespace+'.json'),{nativeSiteId:'different',pages:{about:{phase:'ready',id:'F1464785199'}}});await atomic(file,manifest([{...op,target:{pageKey:'about'}}]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.equal(result.browserWrites,0);
});

test('managed asset keys resolve scoped native IDs, retain keys in pull and reject wrong-page mappings',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs');const stateFile=path.join(root,'media',hash({profile:config.profile,siteId:'123'})+'.json');
 await atomic(stateFile,{images:{hero:{phase:'verified',nativeId:'A100',target:{pageId:'P1',slot:'0'}}}});
 const row={key:'alt',action:'images.alt',target:{pageId:'P1',assetKey:'hero'},expected:'',value:'Approved alt'};await atomic(file,manifest([row]));const remote={value:''},driver=new Driver(remote);driver.read=async op=>{assert.equal(op.target.assetId,'A100');return remote.value;};let result=await runActions(config,file,{driver});assert.equal(result.updated,1);
 remote.value='Client alt';result=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});const exported=JSON.parse(await readFile(path.join(root,result.manifest)));assert.equal(exported.actions[0].target.assetKey,'hero');assert.equal(exported.actions[0].value,'Client alt');
 await atomic(file,manifest([{...row,target:{pageId:'P2',assetKey:'hero'}}]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.equal(result.browserWrites,0);
 assert.throws(()=>parseActions(manifest([{...row,target:{pageId:'P1',assetKey:'hero',assetId:'A100'}}])),/not both/);
});

test('clock creation permits an explicit empty-target precondition but rejects invalid timezones',()=>{
 const row={key:'clock',action:'clock.create',target:{pageId:'P1',slot:'0'},expected:null,value:{timezone:'America/Toronto',format:'{hour}:{minute}',twentyFourHour:true,padHour:true}};
 assert.equal(parseActions(manifest([row])).actions[0].expected,null);
 assert.throws(()=>parseActions(manifest([{...row,value:{...row.value,timezone:'Not/A-Timezone'}}])),/Unsupported timezone/);
});

test('link removal shares exact destination baseline and preserves changed client links',async t=>{
 const {config,file}=await setup(t),target={pageId:'P1',slot:'0'},a={link:{href:'https://example.com/first',newTab:false}},b={link:{href:'https://example.com/client',newTab:false}},remote={value:a};
 await atomic(file,manifest([{key:'link',action:'links.external',target,value:a}]));assert.equal((await runActions(config,file,{driver:new Driver(remote)})).unchanged,1);
 remote.value=b;await atomic(file,manifest([{key:'remove',action:'links.remove',target,value:{link:null}}]));const r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.conflicts,1);assert.equal(r.browserWrites,0);assert.deepEqual(remote.value,b);
});

test('image replacement asset keys resolve locally and size aliases retain old client baselines',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs');await atomic(path.join(root,'media',hash({profile:config.profile,siteId:'123'})+'.json'),{images:{replacement:{phase:'verified',nativeId:'A200',target:{pageId:'P1',slot:'1'}}}});
 const row={key:'replace',action:'images.replace',target:{pageId:'P1',slot:'0'},expected:{assetId:'A100'},value:{assetKey:'replacement'}};await atomic(file,manifest([row]));let r=await runActions(config,file,{driver:new Driver({value:{assetId:'A100'}})});assert.equal(r.updated,1);
 const target={pageId:'P1',assetId:'A100'},old={mode:'width',scale:'100'},remote={value:{mode:'width',scale:'80'}},stateFile=path.join(root,'actions',`${hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:'123',version:1})}.json`);
 await atomic(stateFile,{version:1,fields:{[hash({action:'images.size',target})]:{properties:['mode','scale'],baseline:{local:old,remote:old}}}});
 const size={key:'size',action:'images.size',target:{pageId:'P1',slot:'0'},value:old};await atomic(file,manifest([size]));const driver=new Driver(remote);driver.normalizeTarget=async op=>({target:{pageId:'P1',slot:'0'},aliases:[target]});r=await runActions(config,file,{driver});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);
 await atomic(file,manifest([size,{...size,key:'alias',target}]));r=await runActions(config,file,{driver});assert.equal(r.status,'blocked');assert.equal(r.browserWrites,0);
});

test('native Columns widths and reset share ownership and require a complete twelve-unit layout',()=>{
 const make=(action,value,expected)=>({version:1,siteId:'test',actions:[{key:'columns',action,target:{pageId:'P1'},value,...(expected?{expected}:{})}]});
 const widths=parseActions(make('columns.widths',{spans:[4,8]},{spans:[null,null]})).actions[0],reset=parseActions(make('columns.reset_widths',{spans:[null,null]},{spans:[4,8]})).actions[0];assert.equal(actionIdentity(widths),actionIdentity(reset));assert.throws(()=>parseActions(make('columns.widths',{spans:[4,4]})),/twelve units/);assert.throws(()=>parseActions(make('columns.widths',{spans:[null,8]})),/twelve units/);assert.throws(()=>parseActions(make('columns.reset_widths',{spans:[6,6]})),/automatic/);
});

test('gallery asset-key arrays resolve in the executor and reject duplicate resolved assets before writes',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs'),mediaFile=path.join(root,'media',hash({profile:config.profile,siteId:'123'})+'.json');const assets={first:{phase:'verified',nativeId:'A100',target:{pageId:'P1'}},second:{phase:'verified',nativeId:'A200',target:{pageId:'P1'}}};await atomic(mediaFile,{images:assets});
 const op={key:'gallery',action:'galleries.create',target:{pageId:'P1',slot:'0'},expected:null,value:{type:'grid',assetKeys:['first','second']}};await atomic(file,manifest([op]));const remote={value:null};let r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.updated,1);assert.deepEqual(remote.value,{type:'grid',assetIds:['A100','A200']});r=await runActions(config,file,{mode:'pull',driver:new Driver(remote)});assert.equal(r.status,'ok');assert.deepEqual(JSON.parse(await readFile(path.join(root,r.manifest))).actions[0].value.assetKeys,['first','second']);assets.second.nativeId='A100';await atomic(mediaFile,{images:assets});r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.status,'blocked');assert.equal(r.browserWrites,0);assert.throws(()=>parseActions(manifest([{...op,value:{type:'grid',assetKeys:['first','first']}}])),/unique/);
});

test('gallery layout aliases preserve client changes and share one ownership baseline',async t=>{
 const {config,file}=await setup(t),target={pageId:'P1',slot:'0'},base={type:'grid'},remote={value:base};
 const row={key:'layout',action:'galleries.mode',target,value:base};
 assert.throws(()=>parseActions(manifest([row,{...row,key:'alias',action:'galleries.type'}])),/Duplicate/);
 await atomic(file,manifest([row]));assert.equal((await runActions(config,file,{driver:new Driver(remote)})).unchanged,1);
 remote.value={type:'columnized'};await atomic(file,manifest([{...row,action:'galleries.type'}]));let result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.preserved,1);assert.equal(result.browserWrites,0);
 await atomic(file,manifest([{...row,action:'galleries.type',value:{type:'justify'}}]));result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.conflicts,1);assert.equal(result.browserWrites,0);assert.deepEqual(remote.value,{type:'columnized'});
});

test('page and Set homepage aliases retain one common ancestor per viewport',async t=>{const {config,file}=await setup(t),remote={desktop:'P1',mobile:'P7'};class HomeDriver{constructor(){this.site={id:'123'};this.actions=0;}async open(){}async close(){}async read(op){return remote[op.target.viewport];}async write(op,value){this.actions++;remote[op.target.viewport]=value;return value;}}const page={key:'home',action:'pages.homepage',target:{viewport:'desktop'},value:'P1'},set={...page,key:'set-home',action:'sets.homepage'};assert.throws(()=>parseActions(manifest([page,set])),/Duplicate/);await atomic(file,manifest([page]));assert.equal((await runActions(config,file,{driver:new HomeDriver()})).unchanged,1);remote.desktop='S2';await atomic(file,manifest([set]));let r=await runActions(config,file,{driver:new HomeDriver()});assert.equal(r.preserved,1);assert.equal(r.browserWrites,0);await atomic(file,manifest([{...set,value:'S3'}]));r=await runActions(config,file,{driver:new HomeDriver()});assert.equal(r.conflicts,1);assert.equal(remote.desktop,'S2');assert.equal(r.browserWrites,0);await atomic(file,manifest([{...set,target:{viewport:'mobile'},expected:'P7',value:'S8'}]));r=await runActions(config,file,{driver:new HomeDriver()});assert.equal(r.updated,1);assert.deepEqual(remote,{desktop:'S2',mobile:'S8'});});

test('known preservation failures remain blocked even when the managed value matches on retry',async t=>{
 const {preservationError}=await import('../src/errors.mjs');const {config,file}=await setup(t),remote={value:'Old'},driver=new Driver(remote);driver.write=async(_,value)=>{driver.actions++;remote.value=value;throw preservationError('Neighbor changed after save');};
 let result=await runActions(config,file,{driver});assert.equal(result.status,'blocked');assert.equal(remote.value,'New');
 result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.status,'blocked');assert.match(result.message,/Prior native preservation/);assert.equal(result.recovered,0);assert.equal(result.browserWrites,0);
 result=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.equal(result.status,'blocked');assert.equal(result.manifest,undefined);
});

test('font keys resolve verified native identities and pull preserves stable references',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs');const fontId='font-'+ 'a'.repeat(24),oldId='font-'+ 'b'.repeat(24),stateFile=path.join(root,'fonts',hash({profile:config.profile,siteId:'123'})+'.json');await atomic(stateFile,{fonts:{display:{phase:'verified',identity:{fontId,name:'Display Regular'}}}});
 const op={key:'font',action:'fonts.select',target:{styleId:'bodycopy'},expected:{fontId:oldId},value:{fontKey:'display'}};await atomic(file,manifest([op]));const remote={value:{fontId:oldId}};let out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.updated,1);assert.deepEqual(remote.value,{fontId});out=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.deepEqual(JSON.parse(await readFile(path.join(root,out.manifest))).actions[0].value,{fontKey:'display'});
 remote.value={fontId:oldId};out=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.deepEqual(JSON.parse(await readFile(path.join(root,out.manifest))).actions[0].value,{fontId:oldId});assert.equal(out.browserWrites,0);
 await atomic(stateFile,{fonts:{display:{phase:'captured',identity:{fontId,name:'Display Regular'}}}});out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.status,'blocked');assert.equal(out.browserWrites,0);assert.throws(()=>parseActions(manifest([{...op,value:{fontId,fontKey:'display'}}])),/not both/);assert.throws(()=>parseActions(manifest([{...op,value:{fontKey:'__proto__'}}])));
});

test('native Columns creation is immutable while client layout changes remain preserved',async t=>{const {config,file}=await setup(t),row={key:'columns',action:'columns.create',target:{pageId:'P1',componentId:'generic-layout'},expected:null,value:{count:3,gutter:1}},remote={value:null};await atomic(file,manifest([row]));let out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.updated,1);out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.browserWrites,0);await atomic(file,manifest([{...row,value:{count:4,gutter:1}}]));out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.conflicts,1);assert.equal(out.browserWrites,0);remote.value={count:5,gutter:2};await atomic(file,manifest([row]));out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.preserved,1);assert.equal(out.browserWrites,0);assert.throws(()=>parseActions(manifest([{key:'text',action:'text.rich_read',target:{pageId:'P1',slot:'2'}}])));assert.equal(parseActions(manifest([{key:'text',action:'text.rich_read',target:{pageId:'P1',componentId:'generic-layout',slot:'11'}}])).actions[0].target.slot,'11');});
test('canonical component targets retain old shared-link client baselines',async t=>{const {config,file}=await setup(t),target={pageId:'P1',slot:'0'},base={link:{href:'https://example.com/old',newTab:false}},remote={value:base},row={key:'link',action:'links.external',target,value:base};await atomic(file,manifest([row]));await runActions(config,file,{driver:new Driver(remote)});remote.value={link:{href:'https://example.com/client',newTab:false}};await atomic(file,manifest([{...row,action:'links.remove',target:{...target,componentId:'native-layout'},value:{link:null}}]));const driver=new Driver(remote);driver.normalizeTarget=async op=>({target:op.target,aliases:[target]});const out=await runActions(config,file,{driver});assert.equal(out.conflicts,1);assert.equal(out.browserWrites,0);});

test('target field order and managed page references retain historical action ownership',async t=>{
 const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs'),target={pageId:'P1',componentId:'generic',slot:'2'},base={type:'grid'},remote={value:{type:'slideshow'}};
 const row={key:'type',action:'galleries.type',target,value:base,expected:remote.value};
 const stateFile=path.join(root,'actions',hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:'123',version:1})+'.json');
 await atomic(path.join(root,'compose',hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:config.siteId,version:1})+'.json'),{nativeSiteId:'123',pages:{generic:{id:'P1',phase:'ready'}}});
 const orders=[['pageId','componentId','slot'],['pageId','slot','componentId'],['componentId','pageId','slot'],['componentId','slot','pageId'],['slot','pageId','componentId'],['slot','componentId','pageId']];
 for(const keys of orders){
  const ordered=Object.fromEntries(keys.map(k=>[k,target[k]]));assert.equal(actionIdentity({...row,target:ordered}),actionIdentity(row));
  const legacy=hash({action:'galleries.type',target:ordered});await atomic(stateFile,{version:1,fields:{[legacy]:{properties:['type'],baseline:{local:base,remote:base}}}});
  for(const requested of [target,{componentId:'generic',slot:'2',pageKey:'generic'}]){
   await atomic(file,manifest([{...row,target:requested}]));const result=await runActions(config,file,{driver:new Driver(remote)});assert.equal(result.preserved,1);assert.equal(result.browserWrites,0);
  }
  const state=JSON.parse(await readFile(stateFile));assert.deepEqual(Object.keys(state.fields),[actionIdentity(row)]);
 }
 await atomic(file,manifest([row,{...row,key:'alias',target:{slot:'2',componentId:'generic',pageKey:'generic'}}]));const duplicate=await runActions(config,file,{driver:new Driver(remote)});assert.equal(duplicate.status,'blocked');assert.match(duplicate.message,/same native action ownership/);assert.equal(duplicate.browserWrites,0);
 const history={properties:['type'],baseline:{local:base,remote:base}},other={properties:['type'],baseline:{local:remote.value,remote:remote.value}};
 await atomic(stateFile,{version:1,fields:{[hash({action:'galleries.type',target})]:history,[hash({action:'galleries.type',target:{slot:'2',componentId:'generic',pageId:'P1'}})]:other}});await atomic(file,manifest([row]));const conflict=await runActions(config,file,{driver:new Driver(remote)});assert.equal(conflict.status,'blocked');assert.match(conflict.message,/Conflicting legacy/);assert.equal(conflict.browserWrites,0);
});

test('managed style references resolve target and content values, retain pull keys and reject wrong-scope mappings',async t=>{const {config,file,root}=await setup(t),{hash}=await import('../src/model.mjs'),stateFile=path.join(root,'styles',hash({profile:config.profile,siteId:'123'})+'.json');await atomic(stateFile,{styles:{display:{status:'verified',id:'.display',name:'Display'}}});const style={key:'style',action:'text.style_apply',target:{pageId:'P1',componentId:'generic',slot:'2'},expected:{style:'bodycopy'},value:{styleKey:'display'}},remote={value:{style:'bodycopy'}};await atomic(file,manifest([style]));let out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.updated,1);assert.deepEqual(remote.value,{style:'.display'});out=await runActions(config,file,{driver:new Driver(remote),mode:'pull'});assert.deepEqual(JSON.parse(await readFile(path.join(root,out.manifest))).actions[0].value,{styleKey:'display'});const fontId='font-'+ 'a'.repeat(24),font={key:'font',action:'fonts.select',target:{styleKey:'display'},value:{fontId}};remote.value={fontId};await atomic(file,manifest([font]));const d=new Driver(remote);d.read=async op=>{assert.deepEqual(op.target,{styleId:'.display'});return remote.value;};out=await runActions(config,file,{driver:d});assert.equal(out.unchanged,1);await atomic(file,manifest([font,{...font,key:'alias',target:{styleId:'.display'}}]));out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.status,'blocked');assert.match(out.message,/same native action/);assert.equal(out.browserWrites,0);await atomic(stateFile,{styles:{display:{status:'captured',id:'.display'}}});await atomic(file,manifest([font]));out=await runActions(config,file,{driver:new Driver(remote)});assert.equal(out.status,'blocked');assert.equal(out.browserWrites,0);assert.throws(()=>parseActions(manifest([{...font,target:{styleId:'bodycopy',styleKey:'display'}}])),/not both/);assert.throws(()=>parseActions(manifest([{...style,value:{style:'bodycopy',styleKey:'display'}}])),/not both/);});


test('page HTML attribute-order recovery is a no-op and still preserves genuine remote edits',async t=>{
 const {config,file}=await setup(t),{normalizeHTMLAttributeOrder}=await import('../src/html-source.mjs');
 const row={key:'source',action:'code.page_html',target:{pageId:'P1'},expected:'',value:'<p id="intro" class="copy">Approved</p>'},remote={value:'',interrupt:true};
 class Code extends Driver{async write(op,value){this.actions++;this.remote.value=normalizeHTMLAttributeOrder(value);if(this.remote.interrupt)throw new Error('Earlier exact-string verification failed');return this.remote.value;}}
 await atomic(file,manifest([row]));let result=await runActions(config,file,{driver:new Code(remote)});assert.equal(result.status,'blocked');assert.equal(result.browserWrites,1);
 remote.interrupt=false;result=await runActions(config,file,{driver:new Code(remote)});assert.equal(result.status,'ok');assert.equal(result.recovered,1);assert.equal(result.browserWrites,0);
 assert.equal((await runActions(config,file,{driver:new Code(remote)})).browserWrites,0);
 remote.value=remote.value.replace('Approved','Client');result=await runActions(config,file,{driver:new Code(remote)});assert.equal(result.preserved,1);assert.equal(result.browserWrites,0);
 row.value=row.value.replace('Approved','New local');await atomic(file,manifest([row]));result=await runActions(config,file,{driver:new Code(remote)});assert.equal(result.status,'conflict');assert.equal(result.browserWrites,0);
});

test('reviewed interrupted source resolution is audited, exact, zero-write and repeatable',async t=>{
 const {config,file,root}=await setup(t),raw='<p>Words </p>',saved='<p>Words&nbsp;</p>',row={key:'source',action:'code.page_html',target:{pageId:'P1'},expected:'',value:raw},remote={value:'',interrupt:true};
 class Normalizing extends Driver{async write(op,value){return super.write(op,saved);}}
 await atomic(file,manifest([row]));assert.equal((await runActions(config,file,{driver:new Normalizing(remote)})).status,'blocked');
 await atomic(file,manifest([{...row,expected:raw,value:saved}]));
 const options={mode:'resolve',reason:'Reviewed native trailing-space serialization; all neighboring source matches.'};
 let r=await runActions(config,file,{...options,driver:new Driver(remote)});assert.equal(r.resolved,1);assert.equal(r.browserWrites,0);
 const report=JSON.parse(await readFile(path.join(root,r.report)));assert.equal(report.actions[0].resolution.pending.desired,raw);assert.equal(report.actions[0].resolution.pending.before,'');assert.equal(report.actions[0].resolution.reason,options.reason);
 r=await runActions(config,file,{...options,driver:new Driver(remote)});assert.equal(r.unchanged,1);assert.equal(r.browserWrites,0);
 remote.interrupt=false;await atomic(file,manifest([{...row,value:'<p>Next</p>'}]));r=await runActions(config,file,{driver:new Driver(remote)});assert.equal(r.updated,1);
});

test('reviewed resolution rejects stale desired values, exact-source differences, races and preservation failures',async t=>{
 const {config,file,root}=await setup(t),remote={value:'Old',interrupt:true};
 assert.equal((await runActions(config,file,{driver:new Driver(remote)})).status,'blocked');remote.value='Observed';
 const options={mode:'resolve',reason:'Reviewed local report'};
 for(const row of [{...op,expected:'Wrong',value:'Observed'},{...op,expected:'New',value:'Other observed value'},{...op,value:'Observed'}]){
  await atomic(file,manifest([row]));const r=await runActions(config,file,{...options,driver:new Driver(remote)});assert.equal(r.status,'blocked');assert.equal(r.browserWrites,0);
 }
 await atomic(file,manifest([{...op,expected:'New',value:'Observed'}]));
 const racing=new Driver(remote);let reads=0;racing.read=async()=>++reads===1?'Observed':'Changed';
 assert.equal((await runActions(config,file,{...options,driver:racing})).status,'blocked');
 const stateDir=path.join(root,'actions'),stateFile=path.join(stateDir,(await readdir(stateDir))[0]),state=JSON.parse(await readFile(stateFile));
 assert.equal(state.fields[actionIdentity(op)].pending.desired,'New');
 state.fields[actionIdentity(op)].pending.integrityFailure={message:'Neighbor changed'};await atomic(stateFile,state);
 let r=await runActions(config,file,{...options,driver:new Driver(remote)});assert.equal(r.status,'blocked');assert.match(r.message,/preservation failure/);assert.equal(r.browserWrites,0);
 await assert.rejects(runActions(config,file,{mode:'resolve',driver:new Driver(remote)}),/review reason/);
});

test('resolution never invents a pending journal or accepts HTML comparison normalization as review',async t=>{
 const {config,file}=await setup(t),remote={value:'New'};await atomic(file,manifest([{...op,expected:'New'}]));
 assert.equal((await runActions(config,file,{mode:'resolve',reason:'No pending record',driver:new Driver(remote)})).status,'blocked');
 const row={key:'source',action:'code.page_html',target:{pageId:'P2'},expected:'',value:'<p id="a" class="b">Text</p>'};remote.value='';remote.interrupt=true;
 await atomic(file,manifest([row]));await runActions(config,file,{driver:new Driver(remote)});
 remote.value='<p class="b" id="a">Text</p>';await atomic(file,manifest([{...row,expected:row.value}]));
 assert.equal((await runActions(config,file,{mode:'resolve',reason:'Must match exact observed bytes',driver:new Driver(remote)})).status,'blocked');
});
