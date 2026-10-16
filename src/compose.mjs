import {observeReadiness,operationFailure,creationFailure} from './remote.mjs';
import { z } from 'zod';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { CargoTextAdapter } from './native-text.mjs';
import {widgetCodec} from './native-widgets.mjs';
import {decodeRich} from './native-rich-text.mjs';
import { atomic, jsonRead, lock } from './storage.mjs';
import { confined, decide, equal, hash } from './model.mjs';

const reservedSlots = p => [...(p.mediaSlots??[]),...(p.richSlots??[]),...(p.gallerySlots??[]),...Object.keys(p.widgetSlots??{})];
const sameOwnership = (a,b) => ['mediaSlots','richSlots','gallerySlots'].every(type=>equal([...(a[type]??[])].sort(),[...(b[type]??[])].sort())) && equal(a.widgetSlots??{},b.widgetSlots??{});
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine(v => !['__proto__','constructor','prototype'].includes(v));
export const Composition = z.object({version:z.literal(1),siteId:key,pages:z.array(z.object({key,title:z.string().min(1).max(200).refine(v=>v===v.trim()&&!/[\r\n]/.test(v),'Title must be trimmed and single-line'),columns:z.object({left:z.string().max(20000),right:z.string().max(20000)}).strict(),mediaSlots:z.array(z.enum(['left','right'])).max(2).optional(),richSlots:z.array(z.enum(['left','right'])).max(2).optional(),gallerySlots:z.array(z.enum(['left','right'])).max(2).optional(),widgetSlots:z.object({left:z.enum(['clock','marquee']).optional(),right:z.enum(['clock','marquee']).optional()}).strict().optional()}).strict().refine(p=>new Set(reservedSlots(p)).size===reservedSlots(p).length&&reservedSlots(p).every(slot=>p.columns[slot]===''),'Reserved slots must be unique, mutually exclusive and have empty text')).min(1).max(25)}).strict();
export async function loadComposition(root, file) {
  const bytes = await readFile(await confined(root,file));
  if(bytes.length>2_000_000)throw new Error('Composition exceeds 2 MB');
  const result=Composition.parse(JSON.parse(bytes));
  if(new Set(result.pages.map(p=>p.key)).size!==result.pages.length)throw new Error('Duplicate managed page key');
  return result;
}

export class CargoComposer extends CargoTextAdapter {
  async open(){
    await super.open();
    const registry=await jsonRead(path.join(this.config.localRoot,'native',`${this.config.profile}-sites.json`));
    this.homeId=new URL(registry.requests[this.config.nativeTarget].site.editorUrl).pathname.split('/').at(-1);
  }
  async createPage(capture,submitting){
    await this.go(this.homeId);
    await this.page.locator('button.pages-button').click();
    await this.page.locator('button.add-button').click();
    const create=this.page.getByRole('button',{name:'New Page',exact:true});await create.waitFor({state:'visible'});
    await submitting();this.actions++;
    await create.click();
    await this.page.waitForURL(u=>u.origin===`https://${this.site.slug}.cargo.site`&&/^\/edit\/[A-Z][0-9]+$/.test(u.pathname)&&u.pathname!==`/edit/${this.homeId}`);
    const id=new URL(this.page.url()).pathname.split('/').at(-1);
    await capture(id);
    return id;
  }
  async title(id){await this.go(id);return (await this.page.locator('button.pages-button .page-title').innerText()).trim();}
  async initialTitle(id,value){
    // New Page leaves this native input active. A resumed operation that cannot
    // prove this state stops rather than inventing a rename gesture.
    const input=this.page.locator(`.drag-item[data-id="${id}"] input[data-no-dnd="true"]`);
    await input.waitFor({state:'visible'});this.actions++;
    await input.fill(value);await input.press('Enter');await this.page.keyboard.press('Escape');
    const probe=await this.context.newPage();
    try {await this.go(id,probe);if((await probe.locator('button.pages-button .page-title').innerText()).trim()!==value)throw new Error('Native page title did not persist');}finally{await probe.close();}
  }
  async structure(id,mediaSlots=[],richSlots=[],widgetSlots={},gallerySlots=[]){
    await this.go(id);
    const body=this.page.frameLocator('#client-frame').locator(`.page[id="${id}"] bodycopy`);
    const shape=await body.evaluate(el=>({html:el.innerHTML,empty:!el.textContent.trim()&&[...el.children].every(c=>c.tagName==='BR'),sets:el.querySelectorAll('column-set').length}));
    if(shape.empty&&shape.sets===0)return 'blank';
    if(shape.sets!==1||!equal(await body.locator(':scope > column-set > column-unit').evaluateAll(es=>es.map(e=>e.getAttribute('slot'))),['0','1']))throw new Error('Managed native Columns ownership drifted');
    let widgetSource=shape.html;
    if(Object.keys(widgetSlots).length||gallerySlots.length){await this.page.locator('button[tooltip="Code View"]').click();await this.page.getByText('HTML',{exact:true}).click();await this.page.locator('.CodeMirror').waitFor();widgetSource=await this.page.locator('.CodeMirror').evaluate(el=>el.CodeMirror.getValue());}
    for(const field of ['left','right']){if(gallerySlots.includes(field)){const {galleryCodec}=await import('./native-galleries.mjs');await this.page.evaluate(galleryCodec,{source:widgetSource,slot:field==='left'?'0':'1',action:'galleries.read'});continue;}if(widgetSlots[field]){await this.page.evaluate(widgetCodec,{source:widgetSource,slot:field==='left'?'0':'1',action:widgetSlots[field]+'.create'});continue;}if(richSlots.includes(field)){await decodeRich(this.page,shape.html,field==='left'?'0':'1');continue;}if(!mediaSlots.includes(field)){await this.target(id,field);continue;}const unit=body.locator(`:scope > column-set > column-unit[slot="${field==='left'?'0':'1'}"]`);const valid=await unit.evaluate(el=>[...el.childNodes].every(n=>n.nodeType===Node.TEXT_NODE?!n.textContent.trim():['BR','MEDIA-ITEM'].includes(n.nodeName))&&el.querySelectorAll(':scope > media-item').length<=1);if(!valid)throw new Error('Reserved media slot contains unsupported client structure; no replacement attempted');}
    const only=await body.evaluate(el=>[...el.childNodes].every(n=>n.nodeName==='COLUMN-SET'||n.nodeName==='BR'||(n.nodeType===Node.TEXT_NODE&&!n.textContent.trim())));
    if(!only)throw new Error('Managed composition contains additional content; refusing structural substitution');
    return 'columns';
  }
  async insertColumns(id){
    if(await this.structure(id)!=='blank')throw new Error('Columns insertion requires an empty managed page');
    const body=this.page.frameLocator('#client-frame').locator(`.page[id="${id}"] bodycopy`);
    await body.click();await this.page.locator('#layout-template-select[button-state="available"]').click();this.actions++;
    await this.page.getByRole('button',{name:'Columns',exact:true}).click();
    await body.locator(':scope > column-set > column-unit[slot="1"]').waitFor({state:'attached'});
    // Confirm the empty native structure persisted before any text is filled.
    const probe=await this.context.newPage();
    try {await this.go(id,probe);await this.target(id,'left',probe);await this.target(id,'right',probe);}finally{await probe.close();}
  }
  async readFields(id,fields=['left','right']){return this.read({id,fields:fields.map(id=>({id,type:'text'}))});}
  async writeField(id,field,value){await this.go(id);await this.write(id,{id:field,type:'text',value});return (await this.readFields(id,[field]))[field];}
}

export async function compose(config,file,{driver=new CargoComposer(config),control}={}){
 const manifest=await loadComposition(config.workspaceRoot,file);
 if(config.mode!=='cargo'||!config.nativeTarget)throw new Error('Composition requires cargo mode and verified nativeTarget');
 if(manifest.siteId!==config.siteId)throw new Error('Composition siteId does not match config');
 const release=await lock(config.profileDir),runId=randomUUID();
 const namespace=hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:config.siteId,version:1});
 const stateFile=path.join(config.localRoot,'compose',`${namespace}.json`),reportFile=path.join(config.localRoot,'reports',`${runId}.json`);
 const report={runId,operation:'compose',pages:[]};
 const result={status:'ok',operation:'compose',created:0,updated:0,unchanged:0,preserved:0,conflicts:0,recovered:0};
 try{
  const state=await jsonRead(stateFile,{version:1,pages:{}});await control?.checkpoint({phase:'opening'});await driver.open();
  if(state.nativeSiteId&&state.nativeSiteId!==driver.site.id)throw new Error('Composition registry belongs to a different native site');
  state.nativeSiteId=driver.site.id;
  for(const spec of manifest.pages){const prior=Object.hasOwn(state.pages,spec.key)?state.pages[spec.key]:null;if(prior&&!sameOwnership(prior,spec))throw new Error('Managed reserved-slot ownership is immutable; create a new page key for different ownership');}
  const save=()=>atomic(stateFile,state);
  for(const spec of manifest.pages){
   await control?.checkpoint({phase:'page',page:spec.key});
   const mediaSlots=[...(spec.mediaSlots??[])].sort(),richSlots=[...(spec.richSlots??[])].sort(),widgetSlots=spec.widgetSlots??{},gallerySlots=[...(spec.gallerySlots??[])].sort(),textFields=['left','right'].filter(field=>!reservedSlots(spec).includes(field));
   let record=Object.hasOwn(state.pages,spec.key)?state.pages[spec.key]:null;
   if(!record){record={phase:'preparing',requestedTitle:spec.title,mediaSlots,richSlots,widgetSlots,gallerySlots,fields:{},pending:{}};state.pages[spec.key]=record;await save();}
   if(record.phase==='preparing'&&!record.id){
    try{await observeReadiness(()=>driver.createPage(async id=>{record.id=id;record.phase='captured';await save();},async()=>{record.phase='submitted';await save();}), 'Cargo page creation is awaiting remote readiness or confirmation');}
    catch(error){Object.assign(result,creationFailure(error,record,'phase'));throw Object.assign(error,{creationResult:true});}result.created++;
    // Persist intended title before the first naming transaction.
    record.phase='naming';await save();await driver.initialTitle(record.id,spec.title);record.title=spec.title;record.phase='named';await save();
   }else if(!record.id)throw new Error(`Page ${spec.key} creation has no captured ID; no automatic retry`);
   if(['captured','naming'].includes(record.phase)){
    const observed=await driver.title(record.id);
    if(observed!==record.requestedTitle)throw new Error(`Page ${spec.key} title outcome is unresolved; inspect captured page ${record.id}`);
    record.title=observed;record.phase='named';result.recovered++;await save();
   }
   const observedTitle=await driver.title(record.id);
   if(spec.title!==record.title){result.conflicts++;report.pages.push({key:spec.key,id:record.id,conflict:'Changing composition title is not supported; use initial title only'});continue;}
   if(observedTitle!==record.title){result.preserved++;report.pages.push({key:spec.key,id:record.id,preservedTitle:observedTitle});}
   let structure=await driver.structure(record.id,spec.mediaSlots??[],spec.richSlots??[],spec.widgetSlots??{},spec.gallerySlots??[]);
   if(record.phase==='named'){
    if(structure!=='blank')throw new Error(`Page ${spec.key} acquired content before composition; refusing replacement`);
    record.phase='inserting-columns';await save();await driver.insertColumns(record.id);structure=await driver.structure(record.id,spec.mediaSlots??[],spec.richSlots??[],spec.widgetSlots??{},spec.gallerySlots??[]);
    if(structure!=='columns')throw new Error('Native Columns did not persist');
    record.phase='ready';record.fields=Object.fromEntries(textFields.map(field=>[field,{local:'',remote:''}]));await save();
   }else if(record.phase==='inserting-columns'){
    // An insertion whose save outcome is unknown never blindly retries.
    if(structure!=='columns')throw new Error(`Page ${spec.key} Columns outcome is unresolved; no automatic reinsertion`);
    record.phase='ready';record.fields=Object.fromEntries(textFields.map(field=>[field,{local:'',remote:''}]));result.recovered++;await save();
   }else if(structure!=='columns')throw new Error(`Page ${spec.key} structure changed; refusing replacement`);
   for(const field of textFields){
    await control?.checkpoint({phase:'field',page:spec.key,field});
    let remote=(await driver.readFields(record.id,textFields))[field];const local=spec.columns[field];
    if(record.pending[field]){
     const pending=record.pending[field];
     if(!equal(local,pending.desired))throw new Error(`Page ${spec.key}/${field} has a pending different revision`);
     if(equal(remote,pending.desired)){record.fields[field]={local,remote};delete record.pending[field];result.recovered++;await save();}
     else if(!equal(remote,pending.before))throw new Error(`Page ${spec.key}/${field} uncertain write conflicts with current content`);
    }
    const action=decide(local,remote,record.fields[field]);
    report.pages.push({key:spec.key,id:record.id,field,action});
    if(action==='conflict'){result.conflicts++;continue;}
    if(action==='preserve'){result.preserved++;continue;}
    if(action==='equal'){result.unchanged++;record.fields[field]={local,remote};await save();continue;}
    const fresh=(await driver.readFields(record.id,textFields))[field];
    if(!equal(remote,fresh))throw new Error(`Page ${spec.key}/${field} changed before write`);
    record.pending[field]={before:remote,desired:local};await save();
    remote=await driver.writeField(record.id,field,local);
    if(!equal(local,remote))throw new Error('Native composition text failed reload verification');
    record.fields[field]={local,remote};delete record.pending[field];result.updated++;await save();
   }
  }
  if(result.conflicts)result.status='conflict';
 }catch(error){if(!error.creationResult)Object.assign(result,operationFailure(error));report.error=error.message;}
 finally{result.browserWrites=driver.actions;report.result=result;try{await atomic(reportFile,report);}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}

// Local export is a separate read-only browser operation; it never advances
// baselines. Reconcile the exported manifest to explicitly adopt client edits.
export async function pullComposition(config,file,{driver=new CargoComposer(config)}={}){
 const manifest=await loadComposition(config.workspaceRoot,file);
 if(config.mode!=='cargo'||!config.nativeTarget||manifest.siteId!==config.siteId)throw new Error('Composition target does not match native config');
 const release=await lock(config.profileDir),runId=randomUUID();
 const namespace=hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:config.siteId,version:1});
 const result={status:'ok',operation:'compose-pull',imported:0,unresolved:0};const details=[];
 const reportFile=path.join(config.localRoot,'reports',`${runId}.json`),exportFile=path.join(config.localRoot,'reports',`${runId}.composition.json`);
 try{
  const state=await jsonRead(path.join(config.localRoot,'compose',`${namespace}.json`));
  if(!state)throw new Error('No composition baseline exists');await driver.open();
  if(state.nativeSiteId&&state.nativeSiteId!==driver.site.id)throw new Error('Composition registry belongs to a different native site');
  for(const spec of manifest.pages){
   const record=Object.hasOwn(state.pages,spec.key)?state.pages[spec.key]:null;
   const textFields=['left','right'].filter(field=>!reservedSlots(spec).includes(field));
   if(record&&!sameOwnership(record,spec))throw new Error('Managed reserved-slot ownership is immutable');
   if(record?.phase!=='ready'||Object.keys(record.pending).length){result.unresolved++;details.push({key:spec.key,reason:'Missing or pending composition'});continue;}
   if(await driver.title(record.id)!==record.title||spec.title!==record.title){result.unresolved++;details.push({key:spec.key,reason:'Title change needs separate resolution'});}
   if(await driver.structure(record.id,spec.mediaSlots??[],spec.richSlots??[],spec.widgetSlots??{},spec.gallerySlots??[])!=='columns')throw new Error(`Page ${spec.key} has unsupported structure`);
   const remote=await driver.readFields(record.id,textFields);
   for(const field of textFields){
    const action=decide(spec.columns[field],remote[field],record.fields[field]);
    if(action==='preserve'){spec.columns[field]=remote[field];result.imported++;}
    else if(action==='conflict'){result.unresolved++;details.push({key:spec.key,field,reason:'Both local and client content changed'});}
   }
  }
  await atomic(exportFile,manifest);result.manifest=path.relative(config.localRoot,exportFile);
 }catch(error){Object.assign(result,operationFailure(error));}
 finally{try{await atomic(reportFile,{runId,result,details});}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}
