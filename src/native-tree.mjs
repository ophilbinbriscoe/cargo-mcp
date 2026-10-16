import {observeReadiness,creationFailure} from './remote.mjs';
import {preservationError} from './errors.mjs';
import {z} from 'zod';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {CargoComposer} from './compose.mjs';
import {atomic,jsonRead,lock} from './storage.mjs';
import {equal,hash} from './model.mjs';
import {clickNativeMenuOption} from './native-menu.mjs';
const nativeId=z.string().regex(/^[A-Z][0-9]+$/),page=z.object({pageId:nativeId}).strict(),empty=z.object({}).strict();
export const treeContracts={
 'pages.list':{target:empty,readOnly:true},
 'pages.move':{target:page,value:z.object({parentId:z.union([z.literal('root'),nativeId]),beforeId:nativeId.nullable()}).strict()},
 'pages.reorder':{target:page,value:z.object({parentId:z.union([z.literal('root'),nativeId]),beforeId:nativeId.nullable()}).strict()},
 'sets.nest':{target:page,value:z.object({parentId:z.union([z.literal('root'),nativeId]),beforeId:nativeId.nullable()}).strict()},
 'sets.stack':{target:page,value:z.boolean()},
 'pages.stack_site':{target:empty,value:z.boolean()},
 'sets.rename':{target:page,value:z.string().trim().min(1).max(200).refine(v=>!/[\r\n]/.test(v))}
};
const rowSchema=z.object({id:nativeId,parentId:z.union([z.literal('root'),nativeId]),kind:z.enum(['page','set']),title:z.string().max(500),index:z.number().int().nonnegative()}).strict();
export function validateTree(rows){
 const tree=z.array(rowSchema).max(5000).parse(rows),byId=new Map();
 for(const row of tree){if(byId.has(row.id))throw new Error('Duplicate native tree identity');byId.set(row.id,row);}
 for(const row of tree){const seen=new Set([row.id]);let parent=row.parentId;while(parent!=='root'){if(seen.has(parent))throw new Error('Native tree has a parent cycle');seen.add(parent);const entry=byId.get(parent);if(!entry||entry.kind!=='set')throw new Error('Native tree has missing/non-Set parent');parent=entry.parentId;}}
 return tree;
}
const tick=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function openTree(d){await d.go(d.homeId);await d.page.locator('button.pages-button').click();await d.page.locator('.page-list > div').first().waitFor();}
async function scroll(d,delta){
 const viewport=d.page.locator('.page-list > div').first(),box=await viewport.boundingBox();if(!box)throw new Error('Native tree viewport is not visible');
 const previous=await viewport.evaluate(e=>({top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight}));
 if(delta<0&&previous.top===0||delta>0&&previous.top+previous.height>=previous.total-1)return previous;
 await d.page.mouse.move(box.x+box.width/2,box.y+Math.min(box.height/2,100));await d.page.mouse.wheel(0,delta);
 await d.page.waitForFunction(before=>document.querySelector('.page-list > div')?.scrollTop!==before,previous.top,{timeout:3000});await tick(d.page);
 return viewport.evaluate(e=>({top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight}));
}
async function scanTree(d){
 const seen=new Map();await scroll(d,-1000000);let expansions=0;
 for(let step=0;step<12000;step++){
  const rows=await d.page.locator('.page-list .drag-item[data-id]').evaluateAll(es=>es.map(e=>({id:e.dataset.id,parentId:e.dataset.parent,kind:e.querySelector(':scope > .set')?'set':e.querySelector(':scope > .page')?'page':'unknown',title:e.querySelector('.title span')?.textContent??'',position:parseFloat(e.style.top),expanded:!!e.querySelector(':scope > .set[open]')})));
  const closed=rows.find(r=>r.kind==='set'&&!r.expanded);
  if(closed){if(++expansions>5000)throw new Error('Native tree expansion limit exceeded');await d.page.locator(`.drag-item[data-id="${closed.id}"] .summary-arrow`).click();await tick(d.page);seen.clear();await scroll(d,-1000000);continue;}
  for(const row of rows){if(!Number.isFinite(row.position))throw new Error('Native virtual row order is unknown');const prior=seen.get(row.id);if(prior&&!equal(prior,row))throw new Error('Native tree changed while scanning');seen.set(row.id,row);}
  const position=await d.page.locator('.page-list > div').first().evaluate(e=>({top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight}));
  if(position.height<=0)throw new Error('Native tree viewport has no height');
  if(position.top+position.height>=position.total-1)return validateTree([...seen.values()].sort((a,b)=>a.position-b.position).map((r,index)=>({id:r.id,parentId:r.parentId,kind:r.kind,title:r.title,index})));
  const next=await scroll(d,Math.max(40,position.height*0.7));if(next.top<=position.top)throw new Error('Native tree scrolling stalled before reaching the end');
 }
 throw new Error('Native tree scan limit exceeded');
}
export async function readTree(d){return observeReadiness(async()=>{await openTree(d);const a=await scanTree(d),b=await scanTree(d);if(!equal(a,b))throw new Error('Native tree changed during full inventory');return b;},'Cargo page tree is still loading');}
async function findRow(d,id){
 nativeId.parse(id);await scroll(d,-1000000);
 for(let step=0;step<1000;step++){
  const row=d.page.locator(`.page-list .drag-item[data-id="${id}"]`);if(await row.count()){await row.scrollIntoViewIfNeeded();return row;}
  const p=await scroll(d,500);if(p.top+p.height>=p.total-1){const last=d.page.locator(`.page-list .drag-item[data-id="${id}"]`);if(await last.count()){await last.scrollIntoViewIfNeeded();return last;}break;}
 }
 throw new Error(`Native tree target ${id} is missing`);
}
async function setMenu(d,id){const tree=await readTree(d);if(tree.find(r=>r.id===id)?.kind!=='set')throw new Error('Target is not an observed native Set');const row=await findRow(d,id);await row.locator('.set-drag-handle-inner').click({button:'right'});return d.page.getByText('Stack Pages',{exact:true}).locator('..');}
export async function readTreeAction(d,op){
 if(op.action==='pages.list')return readTree(d);
 if(['pages.move','pages.reorder','sets.nest'].includes(op.action))return treePosition(await readTree(d),op.target.pageId);
 if(op.action==='sets.rename'){const row=(await readTree(d)).find(r=>r.id===op.target.pageId);if(row?.kind!=='set')throw new Error('Target is not an observed native Set');return row.title;}
 if(op.action==='sets.stack')return (await setMenu(d,op.target.pageId)).locator('input[type="checkbox"]').isChecked();
 if(op.action==='pages.stack_site'){await openTree(d);await d.page.locator('button.add-button').click();return d.page.getByText('Stack Pages',{exact:true}).locator('..').locator('input[type="checkbox"]').isChecked();}
 throw new Error(`Unsupported native tree reader ${op.action}`);
}
async function rename(d,id,value){await readTree(d);const row=await findRow(d,id),title=row.locator('.title span');await title.click();await title.dblclick();const input=row.locator('input[data-no-dnd="true"]');await input.fill(value);await input.press('Enter');await d.page.keyboard.press('Escape');}
export async function writeTreeAction(d,op,value){
 if(['pages.move','pages.reorder','sets.nest'].includes(op.action))return moveTree(d,op,value);
 if(op.action==='sets.rename'){await readTreeAction(d,op);d.actions++;await rename(d,op.target.pageId,value);}
 else if(['sets.stack','pages.stack_site'].includes(op.action)){
  if(op.action==='pages.stack_site')throw new Error('Native whole-site stacking is not calibrated; no write attempted');const before=await readTreeAction(d,op);if(before===value)return before;const control=d.page.getByText('Stack Pages',{exact:true});await control.waitFor({state:'visible'});d.actions++;await clickNativeMenuOption(control);
 }else throw new Error(`Unsupported native tree writer ${op.action}`);
 const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);
 try{d.page=probe;for(let i=0;i<3;i++){const result=await readTreeAction(d,op);if(equal(result,value))return result;}throw new Error(`Native tree ${op.action} failed independent reload verification`);}finally{d.page=writer;await probe.close();}
}

export function treePosition(tree,id){const row=tree.find(r=>r.id===id);if(!row)throw new Error('Native move target is missing');const siblings=tree.filter(r=>r.parentId===row.parentId);return {parentId:row.parentId,beforeId:siblings[siblings.findIndex(r=>r.id===id)+1]?.id??null};}
export function planTreeMove(tree,id,value){
 validateTree(tree);const row=tree.find(r=>r.id===id);if(!row)throw new Error('Native move target is missing');
 if(id===value.parentId||id===value.beforeId)throw new Error('Cannot move item relative to itself');
 const parent=value.parentId==='root'?null:tree.find(r=>r.id===value.parentId);if(value.parentId!=='root'&&parent?.kind!=='set')throw new Error('Destination is not a native Set');
 let ancestor=parent;while(ancestor){if(ancestor.id===id)throw new Error('Cannot nest a Set in its descendant');ancestor=tree.find(r=>r.id===ancestor.parentId);}
 const before=value.beforeId===null?null:tree.find(r=>r.id===value.beforeId);if(value.beforeId!==null&&before?.parentId!==value.parentId)throw new Error('beforeId is not a sibling in the requested parent');
 const siblings=tree.filter(r=>r.parentId===value.parentId&&r.id!==id);const anchor=before||siblings.at(-1)||parent;if(!anchor)throw new Error('Cannot move to an empty root');
 return {row,anchor,edge:before?'above':siblings.length?'below':'inside',value};
}
// A Set header's lower edge is inside that Set while it is expanded.
// Collapse unrelated subtrees before measuring endpoints so a sibling drop
// cannot silently become a child drop. This changes editor view state only.
export function treeDragLayout(tree,plan){
 const byId=new Map(tree.map(row=>[row.id,row])),keepOpen=new Set();
 for(const row of [plan.row,plan.anchor]){let parent=byId.get(row.parentId);while(parent){keepOpen.add(parent.id);parent=byId.get(parent.parentId);}}
 if(plan.edge==='below'&&plan.anchor.kind==='set'&&keepOpen.has(plan.anchor.id))throw new Error('Cannot append after an ancestor Set in one native drag; move before a sibling outside that Set first');
 if(plan.edge==='inside')keepOpen.add(plan.anchor.id);
 return tree.filter(row=>row.kind==='set'&&!keepOpen.has(row.id)).reverse().map(row=>row.id);
}
async function prepareDragLayout(d,tree,plan){
 for(const id of treeDragLayout(tree,plan)){
  const row=await findRow(d,id),expanded=row.locator(':scope > .set[open]');
  if(await expanded.count()){await row.locator('.summary-arrow').click();await expanded.waitFor({state:'detached'});}
 }
}
async function moveTree(d,op,value){
 const initial=await readTree(d),plan=planTreeMove(initial,op.target.pageId,value);if(op.action==='sets.nest'&&plan.row.kind!=='set')throw new Error('sets.nest requires a Set');if(op.action==='pages.reorder'&&plan.row.parentId!==value.parentId)throw new Error('pages.reorder cannot change parent; use pages.move');
 if(equal(treePosition(initial,plan.row.id),value))return value;
 await prepareDragLayout(d,initial,plan);
 const source=await findRow(d,plan.row.id),target=await findRow(d,plan.anchor.id),viewport=await d.page.locator('.page-list > div').first().boundingBox();
 const handle=source.locator(plan.row.kind==='set'?'.set-drag-handle-inner':'.summary-title');
 const a=await handle.boundingBox(),b=await target.boundingBox();if(!a||!b||!viewport||[a,b].some(r=>r.y<viewport.y||r.y+r.height>viewport.y+viewport.height))throw new Error('Move endpoints must be simultaneously visible; scroll-spanning drags are not calibrated');
 // Native pointer gestures only. The observed indicator must match before mouse-up.
 const x=a.x+a.width/2,y=a.y+a.height/2;let dropped=false;
 try{
  await d.page.mouse.move(x,y);await d.page.mouse.down();await d.page.mouse.move(x,y-12,{steps:5});
  await d.page.mouse.move(b.x+b.width*.65,b.y+b.height*(plan.edge==='above'?.1:plan.edge==='below'?.85:.5),{steps:20});
  if(plan.edge==='inside')await target.locator('.set.hovering-drag').waitFor();
  else if(plan.edge==='below'&&plan.anchor.kind==='set'&&await target.locator(':scope > .set[open]').count())throw new Error('Destination Set expanded during drag; refusing an ambiguous child drop');
  else{const prior=initial[initial.findIndex(r=>r.id===plan.anchor.id)-1];const selector=plan.edge==='above'&&prior?`.page-list .drag-item[data-id="${prior.id}"].indicator-below, .page-list .drag-item[data-id="${plan.anchor.id}"].indicator-above`:`.page-list .drag-item[data-id="${plan.anchor.id}"].indicator-${plan.edge}`;await d.page.locator(selector).first().waitFor();}
  d.actions++;await d.page.mouse.up();dropped=true;
 }finally{if(!dropped){await d.page.keyboard.press('Escape');await d.page.mouse.up();}}
 const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);
 try{d.page=probe;for(let i=0;i<3;i++){
  const after=await readTree(d);if(!equal(treePosition(after,plan.row.id),value))continue;
  const subtree=new Set([plan.row.id]);for(const r of initial)if(subtree.has(r.parentId))subtree.add(r.id);
  const clean=rows=>rows.filter(r=>!subtree.has(r.id)).map(({index,...r})=>r),children=rows=>rows.filter(r=>subtree.has(r.id)&&r.id!==plan.row.id).map(({index,...r})=>r);
  const moved=after.find(r=>r.id===plan.row.id);
  if(moved?.kind!==plan.row.kind||moved?.title!==plan.row.title||!equal(clean(initial),clean(after))||!equal(children(initial),children(after)))throw preservationError('Native move changed neighboring tree structure; inspect local report before retry');
  return value;
 }throw new Error('Native move failed independent reload verification');}finally{d.page=writer;await probe.close();}
}

export class NativeTree extends CargoComposer {
 async inventoryTree(){return readTree(this);}
 async createSet(capture,submitting){
  await openTree(this);await this.page.locator('button.add-button').click();const create=this.page.getByRole('button',{name:'New Set',exact:true});await create.waitFor({state:'visible'});await submitting();this.actions++;await create.click();
  const input=this.page.locator('.drag-item input[data-no-dnd="true"]');await input.waitFor();if(await input.count()!==1)throw new Error('New Set title field is not unique');
  const id=await input.evaluate(e=>e.closest('.drag-item').getAttribute('data-id'));nativeId.parse(id);
  const initialTitle=await input.inputValue();await capture({id,kind:'set',initialTitle});return id;
 }
 async createBlankPage(capture,submitting){
  const id=await super.createPage(async id=>capture({id,kind:'page'}),submitting);await this.go(id);
  const body=this.page.frameLocator('#client-frame').locator(`.page[id="${id}"] bodycopy`),blank=await body.evaluate(e=>!e.textContent.trim()&&[...e.children].every(n=>n.tagName==='BR'));
  if(!blank)throw new Error('New native page was not blank; captured identity retained without replacing content');
  const initialTitle=(await this.page.locator('button.pages-button .page-title').innerText()).trim();await capture({id,kind:'page',initialTitle});return id;
 }
 async duplicatePage(sourceId,capture,submitting){
  const tree=await readTree(this);if(tree.find(r=>r.id===sourceId)?.kind!=='page')throw new Error('Duplicate source is not a native page');
  const row=await findRow(this,sourceId),before=this.page.url();await row.locator('.summary-title').click({button:'right'});const duplicate=this.page.getByRole('button',{name:'Duplicate',exact:true});await duplicate.waitFor({state:'visible'});await submitting();this.actions++;
  await duplicate.click();
  await this.page.waitForURL(u=>u.origin===`https://${this.site.slug}.cargo.site`&&/^\/edit\/[A-Z][0-9]+$/.test(u.pathname)&&u.href!==before&&u.pathname!==`/edit/${sourceId}`);
  const id=new URL(this.page.url()).pathname.split('/').at(-1);await capture({id,kind:'page'});
  await this.page.frameLocator('#client-frame').locator(`.page[id="${id}"][editing="true"] bodycopy`).waitFor();
  const initialTitle=(await this.page.locator('button.pages-button .page-title').innerText()).trim();await capture({id,kind:'page',initialTitle});return id;
 }
 async renameItem(id,title){this.actions++;await rename(this,id,title);const writer=this.page,probe=await this.context.newPage();try{this.page=probe;for(let i=0;i<3;i++){const row=(await readTree(this)).find(r=>r.id===id);if(row?.title===title)return row;}throw new Error('Native tree title did not persist');}finally{this.page=writer;await probe.close();}}
}
export const createSetInput=z.object({requestKey:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine(v=>!['__proto__','constructor','prototype'].includes(v)),title:z.string().trim().min(1).max(200).refine(v=>!/[\r\n]/.test(v))}).strict();
export const createPageInput=createSetInput;
export const createSet=(config,input,{driver=new NativeTree(config)}={})=>createTreeItem(config,input,{driver,kind:'set'});
export const createPage=(config,input,{driver=new NativeTree(config)}={})=>createTreeItem(config,input,{driver,kind:'page'});
async function createTreeItem(config,input,{driver,kind}){
 input=createSetInput.parse(input);if(config.mode!=='cargo'||!config.nativeTarget)throw new Error('Native item creation requires a verified Cargo target');
 const operation='create-'+kind,collection=kind==='set'?'sets':'pages',label=kind==='set'?'Set':'Page';
 const release=await lock(config.profileDir),runId=randomUUID(),reportFile=path.join(config.localRoot,'reports',`${runId}.tree.json`);let result,entry;
 try{await driver.open();const file=path.join(config.localRoot,'tree',`${hash({profile:config.profile,siteId:driver.site.id})}${kind==='page'?'-pages':''}.json`),state=await jsonRead(file,{version:1,[collection]:{}}),save=()=>atomic(file,state);
  entry=Object.hasOwn(state[collection],input.requestKey)?state[collection][input.requestKey]:null;const reused=!!entry;
  if(entry&&entry.title!==input.title)throw new Error(`${label} requestKey already belongs to a different title`);
  if(!entry){entry={status:'preparing',title:input.title};state[collection][input.requestKey]=entry;await save();}
  if(entry.status==='preparing'&&!entry.id)await observeReadiness(()=>driver[kind==='set'?'createSet':'createBlankPage'](async captured=>{entry={...entry,...captured,status:'captured'};state[collection][input.requestKey]=entry;await save();},async()=>{entry.status='submitted';await save();}), 'Cargo item creation is awaiting remote readiness or confirmation');
  if(!entry.id)throw new Error(`${label} creation has no captured identity; no automatic retry`);
  let row=(await driver.inventoryTree()).find(r=>r.id===entry.id);
  if(row?.kind!==kind)throw new Error(`Captured ${label} is missing or changed type; refusing replacement`);
  if(entry.status!=='verified'){
   if(row.title!==entry.title&&row.title!==entry.initialTitle)throw new Error(`Client changed the captured ${label} title or initial title is unknown; refusing overwrite`);
   if(row.title!==entry.title)row=await driver.renameItem(entry.id,entry.title);
   entry.status='verified';await save();
  }
  result={status:'ok',operation,reused,[kind]:{id:entry.id,title:row.title,parentId:row.parentId},browserWrites:driver.actions};
 }catch(error){result={...creationFailure(error,entry),operation,browserWrites:driver.actions};}
 finally{try{await atomic(reportFile,{runId,result});}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}

export const duplicatePageInput=createSetInput.extend({sourceId:nativeId}).strict();
export async function duplicatePage(config,input,{driver=new NativeTree(config)}={}){
 input=duplicatePageInput.parse(input);if(config.mode!=='cargo'||!config.nativeTarget)throw new Error('Duplication requires a verified Cargo target');
 const release=await lock(config.profileDir),runId=randomUUID(),reportFile=path.join(config.localRoot,'reports',`${runId}.tree.json`);let result,entry;
 try{await driver.open();const file=path.join(config.localRoot,'tree',`${hash({profile:config.profile,siteId:driver.site.id})}-duplicates.json`),state=await jsonRead(file,{version:1,requests:{}}),save=()=>atomic(file,state);
  entry=Object.hasOwn(state.requests,input.requestKey)?state.requests[input.requestKey]:null;const reused=!!entry;
  if(entry&&(entry.title!==input.title||entry.sourceId!==input.sourceId))throw new Error('Duplicate requestKey belongs to a different request');
  if(!entry){entry={status:'preparing',title:input.title,sourceId:input.sourceId};state.requests[input.requestKey]=entry;await save();}
  if(entry.status==='preparing'&&!entry.id)await observeReadiness(()=>driver.duplicatePage(input.sourceId,async captured=>{entry={...entry,...captured,status:'captured'};state.requests[input.requestKey]=entry;await save();},async()=>{entry.status='submitted';await save();}), 'Cargo duplication is awaiting remote readiness or confirmation');
  if(!entry.id)throw new Error('Duplication has no captured identity; no automatic retry');
  let row=(await driver.inventoryTree()).find(r=>r.id===entry.id);
  if(row?.kind!=='page')throw new Error('Captured duplicate is missing or changed type; refusing replacement');
  if(entry.status!=='verified'){
   if(row.title!==entry.title&&row.title!==entry.initialTitle)throw new Error('Duplicate title changed or initial title is unknown; refusing overwrite');
   if(row.title!==entry.title)row=await driver.renameItem(entry.id,entry.title);
   entry.status='verified';await save();
  }
  result={status:'ok',operation:'duplicate-page',reused,page:{id:entry.id,title:row.title,parentId:row.parentId},browserWrites:driver.actions};
 }catch(error){result={...creationFailure(error,entry),operation:'duplicate-page',browserWrites:driver.actions};}
 finally{try{await atomic(reportFile,{runId,result});}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}
export function registerTreeCreation(server,configLoader){
 for(const [name,schema,fn,description]of [['cargo_create_page',createPageInput,createPage,'Create a blank native Page with captured identity and stable request-key reuse. Does not insert layouts or overwrite later client content.'],['cargo_create_set',createSetInput,createSet,'Create a native Set with captured identity and stable request-key reuse. No publishing or deletion.'],['cargo_duplicate_page',duplicatePageInput,duplicatePage,'Duplicate an existing native page using Cargo UI, name the copy and capture its identity. Stable request key prevents duplicate copies.']])server.registerTool(name,{description,inputSchema:schema,annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}},async args=>{try{const result=await fn(await configLoader(),args);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
}

export {findRow as findNativeTreeRow};
