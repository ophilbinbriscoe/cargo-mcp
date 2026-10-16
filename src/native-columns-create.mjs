import {z} from 'zod';import {componentId,componentCodec,inspectComponent} from './native-components.mjs';import {equal} from './model.mjs';import {preservationError} from './errors.mjs';
const page=z.object({pageId:z.string().regex(/^[A-Z][0-9]+$/)}).strict();
export const columnCreationContracts={
 'columns.list':{target:page,readOnly:true},
 'columns.create':{createOnly:true,target:page.extend({componentId}),value:z.object({count:z.number().int().min(1).max(12),gutter:z.number().finite().min(0).max(100).default(1)}).strict(),expected:z.null()}
};
const code=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
export async function readColumnCreation(d,op){const source=await d.read(code(op));if(op.action==='columns.list')return (await d.page.evaluate(componentCodec,{source})).components;const component=await inspectComponent(d.page,source,op.target.componentId);return component.missing?null:{count:component.record.count,gutter:component.record.gutter};}
export async function writeColumnCreation(d,op,value){
 const source=await d.read(code(op)),before=await d.page.evaluate(componentCodec,{source,componentId:op.target.componentId,insert:value});if(await d.read(code(op))!==source)throw new Error('Page changed before native Columns insertion');let saved;
 try{saved=await d.write(code(op),before.patched);}catch(error){if(error.message!=='Native code.page_html did not persist after independent reload')throw error;const writer=d.page,probe=await d.context.newPage();try{d.page=probe;saved=await d.read(code(op));}finally{d.page=writer;await probe.close();}}
 const after=await inspectComponent(d.page,saved,op.target.componentId);if(after.missing||!after.empty||after.without!==before.signature||!equal({count:after.record.count,gutter:after.record.gutter},value))throw preservationError('Columns insertion changed existing content or failed native identity verification');
 // Prove native selection/editability, rather than merely accepting saved HTML.
 await d.go(op.target.pageId);const body=d.page.frameLocator('#client-frame').locator(`.page[id="${op.target.pageId}"] bodycopy`),set=body.locator(`:scope > column-set[id="${op.target.componentId}"]`);if(await set.count()!==1||!await set.locator(':scope > column-unit').evaluateAll(es=>es.every(e=>e.isContentEditable)))throw preservationError('Inserted Columns did not retain native editing controls');await set.hover();await d.page.frameLocator('#client-frame').getByRole('button',{name:'Columns',exact:true}).click();await d.page.locator('[id="scrubber/columns"]').waitFor();if(Number(await d.page.locator('[id="scrubber/columns"]').inputValue())!==value.count)throw preservationError('Inserted native Columns panel disagrees with saved component');return value;
}
