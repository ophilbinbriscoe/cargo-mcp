import {columnSlotTarget} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {readImageClasses,writeImageClasses} from './native-image-classes.mjs';
import {readImageCode,writeImageCode} from './native-image-code.mjs';
import {z} from 'zod';import {equal} from './model.mjs';
const id=z.string().regex(/^[A-Z][0-9]+$/),target=z.object({pageId:id,assetId:id}).strict(),slotTarget=columnSlotTarget;
export const mediaActionContracts={
 'images.html_class':{target,value:z.object({classes:z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/).refine(v=>v!=='zoomable','Cargo owns the zoomable class')).max(32).refine(v=>new Set(v).size===v.length,'Class names must be unique')}).strict().transform(v=>({classes:[...v.classes].sort()}))},
 'images.alt':{target,value:z.string().max(600)},
 'images.caption':{target,value:z.string().max(20000)},
 'images.replace':{target:slotTarget,value:z.object({assetId:id}).strict()},
 'images.size':{target:z.union([target,slotTarget]),value:z.object({mode:z.enum(['width','height','fit']),scale:z.string().regex(/^\d+(?:\.\d+)?(?:px|%|rem|em|vw|vh)?$/)}).strict().transform(v=>({...v,scale:v.scale.replace(/%$/,'')}))}
};
async function selected(d,op){await d.go(op.target.pageId);const item=d.page.frameLocator('#client-frame').locator(`.page[id="${op.target.pageId}"] bodycopy media-item[hash="${op.target.assetId}"]`);if(await item.count()!==1)throw new Error('Native image identity is missing or used more than once on the page');return item;}
async function menu(d,op){const item=await selected(d,op);await item.click({button:'right'});await d.page.locator('.uiWindow[window-name="imageoptions"] input[id="scrubber/scale"]').waitFor();return item;}
async function signature(d,op){return d.page.frameLocator('#client-frame').locator(`.page[id="${op.target.pageId}"] bodycopy`).evaluate((body,{id,action})=>{const walk=n=>{if(n.nodeType===Node.TEXT_NODE)return {text:n.textContent};if(n.nodeType===Node.COMMENT_NODE)return {comment:n.textContent};const selected=n.nodeName==='MEDIA-ITEM'&&n.getAttribute('hash')===id,omit=action==='images.alt'?['alt']:action==='images.size'?['scale','limit-by']:[];return {tag:n.nodeName,attrs:[...n.attributes].filter(a=>!selected||!omit.includes(a.name)).map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])),children:[...n.childNodes].filter(c=>!(selected&&action==='images.caption'&&c.nodeName==='FIGCAPTION'&&c.getAttribute('slot')==='caption')).map(walk)};};return [...body.childNodes].map(walk);},{id:op.target.assetId,action:op.action});}
export async function readMediaAction(d,op){
 if(op.action==='images.html_class')return readImageClasses(d,op);
 if(['images.size','images.replace'].includes(op.action))return mediaActionContracts[op.action].value.parse(await readImageCode(d,op));
 if(op.action==='images.caption'){const item=await selected(d,op),caption=item.locator(':scope > figcaption[slot="caption"]');if(!await caption.count())return '';if(await caption.count()!==1||!await caption.evaluate(el=>[...el.childNodes].every(n=>n.nodeType===Node.TEXT_NODE||n.nodeName==='BR')))throw new Error('Caption contains rich or ambiguous content; plain-text editing refused');return mediaActionContracts[op.action].value.parse(await caption.innerText());}
 await menu(d,op);
 if(op.action==='images.alt'){await d.page.getByRole('button',{name:'ALT',exact:true}).click();const input=d.page.locator('.uiWindow[window-name="alt-window"] textarea[placeholder="Alt text..."]');await input.waitFor();return mediaActionContracts[op.action].value.parse(await input.inputValue());}
 throw new Error(`Unsupported media action ${op.action}`);
}
export async function writeMediaAction(d,op,value){
 if(op.action==='images.html_class')return writeImageClasses(d,op,value);
 if(['images.size','images.replace'].includes(op.action))return writeImageCode(d,op,mediaActionContracts[op.action].value.parse(value));
 await readMediaAction(d,op);const before=await signature(d,op);d.actions++;
 if(op.action==='images.caption'){let item=d.page.frameLocator('#client-frame').locator(`.page[id="${op.target.pageId}"] bodycopy media-item[hash="${op.target.assetId}"]`),caption=item.locator(':scope > figcaption[slot="caption"]');if(!await caption.count()){await item.click({button:'right'});await d.page.getByRole('button',{name:'Caption...',exact:true}).click();await caption.waitFor({state:'visible'});}await caption.fill(value);if(!await caption.evaluate(el=>el.contains(window.getSelection()?.anchorNode)))throw new Error('Caption selection moved outside target');await d.page.keyboard.press('Space');await d.page.keyboard.press('Backspace');}
 else if(op.action==='images.alt'){const input=d.page.locator('.uiWindow[window-name="alt-window"] textarea');await input.fill(value);await input.press('Tab');await d.page.keyboard.press('Escape');}
 else throw new Error(`Unsupported media writer ${op.action}`);
 const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);
 try{d.page=probe;for(let i=0;i<3;i++){const observed=await readMediaAction(d,op);if(!equal(observed,value))continue;if(!equal(before,await signature(d,op)))throw preservationError('Media metadata changed neighboring content; inspect before retry');return observed;}throw new Error('Native media metadata did not persist in independent reload');}finally{d.page=writer;await probe.close();}
}
