import {columnPageTarget,inspectComponent} from './native-components.mjs';
import {columnCreationContracts,readColumnCreation,writeColumnCreation} from './native-columns-create.mjs';
import {preservationError} from './errors.mjs';
import {z} from 'zod';
import {readColumnCode,writeColumnCode} from './native-column-code.mjs';
import {equal} from './model.mjs';
const target=columnPageTarget;
const spans=z.object({spans:z.array(z.number().int().min(1).max(12).nullable()).min(1).max(12)}).strict();
const desiredSpans=spans.refine(v=>v.spans.every(n=>n===null)||v.spans.every(n=>n!==null)&&v.spans.reduce((a,b)=>a+b,0)===12,'Explicit widths must fill twelve units, or all must be automatic');
export const columnContracts={
 ...columnCreationContracts,
 'columns.widths':{target,value:desiredSpans,expected:spans},
 'columns.reset_widths':{target,value:spans.refine(v=>v.spans.every(n=>n===null),'Reset requires automatic widths'),expected:spans},
 'columns.mobile_stack':{target,value:z.object({stack:z.boolean(),hideEmpty:z.boolean()}).strict()},
 'columns.count':{target,value:z.object({count:z.number().int().min(1).max(12)}).strict()},
 'columns.gutter':{target,value:z.object({gutter:z.number().finite().min(0).max(100)}).strict()}
};
async function component(driver,target){const id=target.pageId;await driver.go(id);const body=driver.page.frameLocator('#client-frame').locator(`.page[id="${id}"] bodycopy`),set=body.locator(target.componentId?`:scope > column-set[id="${target.componentId}"]`:':scope > column-set');if(await set.count()!==1||!target.componentId&&await body.locator('column-set').count()!==1||target.componentId&&await body.locator(`[id="${target.componentId}"]`).count()!==1)throw new Error('Columns settings require an unambiguous direct native component');return set;}
async function panel(driver,target){const set=await component(driver,target);await set.hover();await driver.page.frameLocator('#client-frame').getByRole('button',{name:'Columns',exact:true}).click();await driver.page.locator('[id="scrubber/columns"]').waitFor();return set;}
const inputs={'columns.count':['count','scrubber/columns'],'columns.gutter':['gutter','scrubber/gutter']};
export async function readColumns(driver,op){if(columnCreationContracts[op.action])return readColumnCreation(driver,op);if(!inputs[op.action])return readColumnCode(driver,op);await panel(driver,op.target);const[key,id]=inputs[op.action],value=Number(await driver.page.locator(`[id="${id}"]`).inputValue());if(!Number.isFinite(value))throw new Error('Unsupported native Columns numeric value');return {[key]:value};}
async function signature(set){return set.evaluate(el=>[...el.children].map(e=>({slot:e.getAttribute('slot'),html:e.innerHTML,empty:!e.textContent.trim()&&[...e.children].every(c=>c.tagName==='BR')})));}
export async function writeColumns(driver,op,value){
 if(columnCreationContracts[op.action])return writeColumnCreation(driver,op,value);
 if(!inputs[op.action])return writeColumnCode(driver,op,value);
 const outsideBefore=op.target.componentId?await inspectComponent(driver.page,await driver.read({action:'code.page_html',target:{pageId:op.target.pageId}}),op.target.componentId):null;
 const set=await panel(driver,op.target),before=await signature(set),[key,id]=inputs[op.action];
 if(op.action==='columns.count'&&value.count<before.length&&before.slice(value.count).some(c=>!c.empty))throw new Error('Removing nonempty Columns is not supported; move content first');
 driver.actions++;await driver.setInput(driver.page.locator(`[id="${id}"]`),value[key]);
 const writer=driver.page,probe=await driver.context.newPage();probe.setDefaultTimeout(15000);
 try{driver.page=probe;for(let i=0;i<3;i++){const remote=await readColumns(driver,op);if(!equal(value,remote))continue;const after=await signature(await component(driver,op.target)),retained=op.action==='columns.count'?Math.min(value.count,before.length):before.length;
  if(!equal(before.slice(0,retained),after.slice(0,retained))||op.action==='columns.count'&&after.slice(before.length).some(c=>!c.empty))throw preservationError('Columns update changed retained content; inspect before retry');if(outsideBefore){const outsideAfter=await inspectComponent(driver.page,await driver.read({action:'code.page_html',target:{pageId:op.target.pageId}}),op.target.componentId);if(outsideAfter.outside!==outsideBefore.outside)throw preservationError('Columns update changed neighboring page content');}return remote;}throw new Error('Columns settings did not persist');}finally{driver.page=writer;await probe.close();}
}
