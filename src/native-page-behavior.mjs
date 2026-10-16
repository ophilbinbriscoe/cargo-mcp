import {preservationError} from './errors.mjs';
import {z} from 'zod';
import {readTree,findNativeTreeRow,readTreeAction} from './native-tree.mjs';
import {equal} from './model.mjs';
import {clickNativeMenuOption} from './native-menu.mjs';
const nativeId=z.string().regex(/^[A-Z][0-9]+$/),page=z.object({pageId:nativeId}).strict();
const partial=fields=>z.object(fields).strict().partial().refine(v=>Object.keys(v).length>0,'Specify at least one property');
// These semantic contracts follow official Cargo documentation. Registration
// waits for observed UI bindings; unavailable conditional fields fail closed.
export const pageBehaviorSchemas={
 'pages.homepage':{target:z.object({viewport:z.enum(['desktop','mobile'])}).strict(),value:nativeId,expected:nativeId.nullable()},
 'sets.homepage':{target:z.object({viewport:z.enum(['desktop','mobile'])}).strict(),value:nativeId,expected:nativeId.nullable()},
 'pinning.set':{target:page,value:z.boolean()},
 'pinning.position':{target:page,value:z.enum(['top','bottom'])},
 'pinning.layout':{target:page,value:partial({position:z.enum(['top','bottom']),adjustContents:z.boolean(),fixed:z.boolean(),overlayContents:z.boolean()})},
 'pinning.breakpoints':{target:page,value:partial({desktop:z.boolean(),mobile:z.boolean()})},
 'overlays.set':{target:page,value:z.boolean()},
 'overlays.open_rules':{target:page,value:partial({onLoad:z.boolean(),closeOthers:z.boolean()})},
 'overlays.close_rules':{target:page,value:partial({clickout:z.boolean(),navigation:z.boolean(),selfClose:z.boolean(),delay:z.number().finite().min(0).max(3600)})},
 'overlays.transition':{target:page,value:partial({preset:z.enum(['none','fade','glide','slide','wipe','grow','shrink','rotate']),variation:z.enum(['1','2','3'])})}
};
export function pageBehaviorIdentity(op){
 if(['pages.homepage','sets.homepage'].includes(op.action))return {action:'homepage',target:{viewport:op.target.viewport}};
 return {action:op.action,target:op.target};
}
export function validateHomepageTarget(tree,op,value){
 const entry=tree.find(row=>row.id===value);if(!entry)throw new Error('Requested homepage is absent from the verified native tree');const kind=op.action==='sets.homepage'?'set':'page';if(entry.kind!==kind)throw new Error(`Requested homepage must be a native ${kind}`);return entry;
}
const presets=z.enum(['none','fade','glide-up','glide-left','slide-up','slide-left','slide-right','wipe-up','wipe-left','grow','shrink','rotate']);
export const pageBehaviorContracts={...pageBehaviorSchemas,
 'pinning.layout':{target:page,value:partial({adjustContents:z.boolean(),fixed:z.boolean(),overlayContents:z.boolean()})},
 'overlays.transition':{target:page,value:z.object({preset:presets}).strict()}
};
export function overlayWriteOrder(value,currentSelfClose){if(value.delay!==undefined&&value.selfClose!==true&&!currentSelfClose)throw new Error('Delay requires Close self to be enabled before editing');return Object.entries(value).sort(([a],[b])=>a==='selfClose'?(value.selfClose?-1:1):b==='selfClose'?(value.selfClose?1:-1):0);}
const overlayFields={onLoad:['name','overlay_open_on_load'],closeOthers:['name','overlay_close_others_on_open'],clickout:['name','overlay_close_on_clickout'],navigation:['name','overlay_close_on_navigate'],selfClose:['name','overlay_close_self'],delay:['id','scrubber/overlay_close_delay']};
const pinFields={adjustContents:'button-adjust',fixed:'button-fixed',overlayContents:'button-overlay'};
export function pinButtonValue(key,state){
 if(state==='selected'||(key==='adjustContents'&&state==='required'))return true;
 if(state==='available')return false;
 throw new Error('Requested pin control is unavailable');
}
export async function readPinLayout(panel){const value={};for(const [key,cls]of Object.entries(pinFields))value[key]=pinButtonValue(key,await panel.locator('button.'+cls).getAttribute('button-state'));return value;}
export async function writePinLayout(d,p,value){
 const before=await readPinLayout(p),desired={...before,...value};
 if(!Object.values(desired).some(Boolean))throw new Error('Pinned layout requires adjustContents, fixed or overlayContents');
 // Enable replacement behavior before disabling a required one; re-read because
 // Cargo changes required/selected state as other controls change.
 for(const [key,v]of Object.entries(value).sort((a,b)=>Number(b[1])-Number(a[1]))){
  const button=p.locator('button.'+pinFields[key]),state=await button.getAttribute('button-state');
  if(pinButtonValue(key,state)===v)continue;
  if(state==='required')throw new Error('Required pin behavior cannot be disabled');
  d.actions++;await button.click();
 }
 return before;
}
const requested=op=>Object.keys(op.value??op.expected??(op.action==='pinning.layout'?pinFields:op.action==='pinning.breakpoints'?{desktop:1,mobile:1}:op.action==='overlays.open_rules'?{onLoad:1,closeOthers:1}:op.action==='overlays.close_rules'?{clickout:1,navigation:1,selfClose:1,delay:1}:{preset:1}));
async function treeRow(d,id){const tree=await readTree(d),entry=tree.find(r=>r.id===id);if(!entry)throw new Error('Page behavior target is absent from native tree');return {tree,entry,row:await findNativeTreeRow(d,id)};}
export async function rowBehavior(row){return row.evaluate(e=>{const page=e.querySelector(':scope > .page');if(!page)throw new Error('Pin and overlay behaviors require a native page');const pin=!!e.querySelector(':scope > button.pin'),overlay=!!e.querySelector(':scope > button.overlay');if(pin&&overlay)throw new Error('Ambiguous native page behavior');return {pin,overlay};});}
async function contextMenu(d,entry,row){await row.locator(entry.kind==='set'?'.set-drag-handle-inner':'.summary-title').click({button:'right'});}
async function panel(d,id,kind){const {entry,row}=await treeRow(d,id),state=await rowBehavior(row);if(!state[kind])throw new Error(`Native ${kind} is inactive; enable it explicitly before reading or configuring its settings`);await row.locator('button.'+(kind==='pin'?'pin':'overlay')).click();const p=d.page.locator(`.uiWindow[window-name="${kind==='pin'?'pin-settings':'overlay-settings'}"]`);await p.waitFor({state:'visible'});return p;}
async function homepageMenu(d,entry,row){for(let attempt=0;attempt<2;attempt++){await contextMenu(d,entry,row);try{await d.page.getByText('Set as Homepage',{exact:true}).waitFor({state:'visible',timeout:5000});await d.page.getByText('Set as Homepage',{exact:true}).hover();await d.page.getByText('Desktop & Mobile',{exact:true}).waitFor({state:'visible',timeout:5000});return;}catch(error){if(attempt)throw error;await d.page.keyboard.press('Escape');}}}
const homeLabel=(d,text)=>d.page.getByText(text,{exact:true}).locator('xpath=ancestor::label[1]');
const homeIndicator=(row,entry)=>row.locator(entry.kind==='set'?':scope > .set > .summary-row > .page-role-buttons > button.home':':scope > button.home');
export async function homepageAssignments(d){const tree=await readTree(d),result={desktop:null,mobile:null},candidates=[];for(const entry of tree){const row=await findNativeTreeRow(d,entry.id);if(await homeIndicator(row,entry).count())candidates.push(entry);}for(const entry of candidates){await readTree(d);const row=await findNativeTreeRow(d,entry.id);if(!await homeIndicator(row,entry).count())throw new Error('Homepage ownership changed while reading');await homepageMenu(d,entry,row);const both=await homeLabel(d,'Desktop & Mobile').locator('input').isChecked();for(const viewport of ['desktop','mobile']){const selected=both||await homeLabel(d,viewport==='desktop'?'Desktop':'Mobile').locator('input').isChecked();if(selected){if(result[viewport]&&result[viewport]!==entry.id)throw new Error('Ambiguous native homepage ownership');result[viewport]=entry.id;}}await d.page.keyboard.press('Escape');}return result;}
export async function readPageBehavior(d,op){
 if(['pages.homepage','sets.homepage'].includes(op.action))return (await homepageAssignments(d))[op.target.viewport];
 const kind=op.action.startsWith('pinning.')?'pin':'overlay';
 if(op.action.endsWith('.set'))return (await rowBehavior((await treeRow(d,op.target.pageId)).row))[kind];
 const p=await panel(d,op.target.pageId,kind),value={};
 if(op.action==='pinning.position')return pageBehaviorContracts[op.action].value.parse(await p.locator('.pin-ui-area').getAttribute('pin-position'));
 if(op.action==='pinning.breakpoints'){const visibility=await p.locator('select[name="pin_options.screen_visibility"]').inputValue();if(!['all','desktop','mobile'].includes(visibility))throw new Error('Unknown native pinned-page visibility');for(const key of requested(op))value[key]=visibility==='all'||visibility===key;return value;}
 for(const key of requested(op)){if(op.action==='pinning.layout'){value[key]=pinButtonValue(key,await p.locator('button.'+pinFields[key]).getAttribute('button-state'));}
 else if(op.action==='overlays.transition')value.preset=await p.locator('select[name="overlay_transition_preset"]').inputValue();
 else{const [attr,name]=overlayFields[key],loc=p.locator(`[${attr}=${JSON.stringify(name)}]`);await loc.waitFor({state:'attached'});value[key]=key==='delay'?Number(await loc.inputValue()):await loc.isChecked();}}
 return pageBehaviorContracts[op.action].value.parse(value);
}
export async function writePageBehavior(d,op,value){
 value=pageBehaviorContracts[op.action].value.parse(value);let pinBefore=null;const homeBefore=['pages.homepage','sets.homepage'].includes(op.action)?await homepageAssignments(d):null;const before=homeBefore?homeBefore[op.target.viewport]:await readPageBehavior(d,op);if(equal(before,value))return before;
 if(['pages.homepage','sets.homepage'].includes(op.action)){
  const tree=await readTree(d),entry=validateHomepageTarget(tree,op,value);if(entry.kind==='set'&&!await readTreeAction(d,{action:'sets.stack',target:{pageId:value}}))throw new Error('Set homepage requires an already-stacked Set; automatic stacking has not been validated');
  await readTree(d);const row=await findNativeTreeRow(d,value);if(entry.kind==='page'){const flags=await rowBehavior(row);if(flags.pin||flags.overlay)throw new Error('Pinned or overlaid pages cannot be assigned as managed homepages');}await homepageMenu(d,entry,row);d.actions++;await clickNativeMenuOption(d.page.getByText(homeBefore[op.target.viewport==='desktop'?'mobile':'desktop']===value?'Desktop & Mobile':op.target.viewport==='desktop'?'Desktop':'Mobile',{exact:true}));
 }else if(op.action.endsWith('.set')){
  const kind=op.action.startsWith('pinning.')?'pin':'overlay',{entry,row}=await treeRow(d,op.target.pageId),flags=await rowBehavior(row);if(value&&flags[kind==='pin'?'overlay':'pin'])throw new Error('Explicitly disable the other page behavior first; pin/overlay replacement is refused');
  if(value){await contextMenu(d,entry,row);const control=d.page.getByRole('button',{name:kind==='pin'?'Pin...':'Overlay...',exact:true});await control.waitFor();d.actions++;await control.click();await d.page.locator(`.uiWindow[window-name="${kind==='pin'?'pin-settings':'overlay-settings'}"]`).waitFor({state:'visible'});}
  else{const p=await panel(d,op.target.pageId,kind);d.actions++;if(kind==='pin')await p.locator('label[for="page_settings_pin"]').click();else await p.getByRole('button',{name:'Remove Overlay',exact:true}).click();}
 }else{
  const kind=op.action.startsWith('pinning.')?'pin':'overlay',p=await panel(d,op.target.pageId,kind);
  if(op.action==='pinning.position'){const control=p.locator('.unpinned-page .pin-indicator');await control.hover();await p.getByText(value==='bottom'?'Pin at the bottom':'Pin at the top',{exact:true}).waitFor({state:'visible'});d.actions++;await control.click();}
  else if(op.action==='pinning.breakpoints'){const current=await p.locator('select[name="pin_options.screen_visibility"]').inputValue(),all={desktop:current==='all'||current==='desktop',mobile:current==='all'||current==='mobile',...value};if(!all.desktop&&!all.mobile)throw new Error('Pinned visibility cannot disable both viewports; unpin explicitly instead');d.actions++;await p.locator('select[name="pin_options.screen_visibility"]').selectOption(all.desktop&&all.mobile?'all':all.desktop?'desktop':'mobile');}
  else if(op.action==='overlays.transition'){d.actions++;await p.locator('select[name="overlay_transition_preset"]').selectOption(value.preset);}
  else if(op.action==='pinning.layout'){pinBefore=await writePinLayout(d,p,value);}
  else{const ordered=overlayWriteOrder(value,await p.locator('input[name="overlay_close_self"]').isChecked());for(const [key,v]of ordered){if(before[key]===v)continue;const [attr,name]=overlayFields[key],loc=p.locator(`[${attr}=${JSON.stringify(name)}]`);d.actions++;if(key==='delay'){await loc.fill(String(v));await loc.press('Enter');}else{const id=await loc.getAttribute('id');await p.locator(`label[for=${JSON.stringify(id)}]`).click();}}}
 }
 const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);try{d.page=probe;for(let i=0;i<3;i++){const pair=homeBefore?await homepageAssignments(d):null,observed=pair?pair[op.target.viewport]:await readPageBehavior(d,op);if(pair&&pair[op.target.viewport==='desktop'?'mobile':'desktop']!==homeBefore[op.target.viewport==='desktop'?'mobile':'desktop'])throw preservationError('Homepage assignment changed the other viewport');if(equal(observed,value)){if(pinBefore){const all=await readPinLayout(await panel(d,op.target.pageId,'pin'));for(const key of Object.keys(pinBefore))if(!Object.hasOwn(value,key)&&all[key]!==pinBefore[key])throw preservationError('Pinned layout changed an unowned behavior');}return observed;}}throw new Error('Native page behavior did not persist after independent reload');}finally{d.page=writer;await probe.close();}
}
