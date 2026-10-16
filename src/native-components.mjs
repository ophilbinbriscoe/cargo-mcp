import {z} from 'zod';
export const componentId=z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,79}$/);
export const columnPageTarget=z.object({pageId:z.string().regex(/^[A-Z][0-9]+$/),componentId:componentId.optional()}).strict();
export const columnSlotTarget=columnPageTarget.extend({slot:z.string().regex(/^(?:[0-9]|1[01])$/)}).refine(v=>v.componentId!==undefined||['0','1'].includes(v.slot),'Legacy unnamed targets support slots0/1; use an explicit componentId for other slots');
// Runs against a detached document only. Standard saved HTML ids identify actual
// Cargo components; no application-private IDs or live DOM mutation are used.
export function componentCodec({source,componentId,insert}){
 if(typeof source!=='string'||source.length>100000)throw new Error('Unsupported native component source size');const parse=s=>new DOMParser().parseFromString(s,'text/html').body,body=parse(source),sets=[...body.querySelectorAll('column-set')];if(sets.length>100)throw new Error('Native Columns inventory exceeds100components');
 const walk=(n,omit)=>{if(n===omit)return {component:true};if(n.nodeType===Node.TEXT_NODE)return {text:n.textContent};if(n.nodeType===Node.COMMENT_NODE)return {comment:n.textContent};return {tag:n.nodeName,attrs:[...n.attributes].map(a=>[a.name,a.value]).sort(([a],[b])=>a.localeCompare(b)),children:[...n.childNodes].map(c=>walk(c,omit))};};
 const serialize=(omit,remove=false)=>JSON.stringify([...body.childNodes].filter(n=>!remove||n!==omit).map(n=>walk(n,remove?null:omit)));
 const info=set=>{const units=[...set.children],id=set.getAttribute('id'),duplicates=id?[...body.querySelectorAll('[id]')].filter(e=>e.id===id).length:0;return {componentId:id,direct:set.parentElement===body,count:units.length,gutter:Number(set.getAttribute('gutter')??1),slots:units.map(u=>u.getAttribute('slot')),addressable:!!id&&/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(id)&&duplicates===1&&set.parentElement===body&&units.length>0&&units.length<=12&&units.every((u,i)=>u.tagName==='COLUMN-UNIT'&&u.getAttribute('slot')===String(i))&&set.querySelectorAll('column-set').length===0};};
 if(componentId===undefined&&!insert)return {components:sets.map(info)};
 if(!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(componentId))throw new Error('Unsupported native component id');const matches=[...body.querySelectorAll('[id]')].filter(e=>e.id===componentId);if(matches.length>1||matches.length===1&&matches[0].tagName!=='COLUMN-SET')throw new Error('Native component id is duplicated or belongs to another element');const set=matches[0];
 if(insert){if(set)throw new Error('Columns creation never replaces an existing component');if(!Number.isInteger(insert.count)||insert.count<1||insert.count>12||!Number.isFinite(insert.gutter)||insert.gutter<0||insert.gutter>100)throw new Error('Invalid native Columns creation settings');const html=`<column-set gutter="${insert.gutter}" id="${componentId}">${Array.from({length:insert.count},(_,i)=>`<column-unit slot="${i}"><br></column-unit>`).join('')}</column-set>`;if(source.length+html.length>100000)throw new Error('Native component insertion exceeds source bound');return {patched:source+html,signature:serialize(),value:{count:insert.count,gutter:insert.gutter}};}
 if(!set)return {missing:true};const record=info(set);if(!record.addressable)throw new Error('Target is not an unambiguous direct native Columns component');
 const candidates=[...source.matchAll(/<column-set\b[^>]*>[\s\S]*?<\/column-set\s*>/gi)].filter(m=>{const fragment=parse(m[0]);return fragment.children.length===1&&fragment.firstElementChild?.outerHTML===set.outerHTML;});if(candidates.length!==1)throw new Error('Native component source cannot be isolated safely');const match=candidates[0];
 return {record,start:match.index,end:match.index+match[0].length,fragment:match[0],outside:serialize(set),without:serialize(set,true),empty:[...set.children].every(u=>[...u.childNodes].every(n=>n.nodeType===Node.TEXT_NODE?!n.textContent.trim():n.nodeName==='BR'))};
}
export async function inspectComponent(page,source,id){return page.evaluate(componentCodec,{source,componentId:id});}
// Canonicalize legacy sole-component addressing only when it is unambiguous.
// This keeps historical conflict baselines attached to the same physical target.
export async function normalizeComponentTarget(d,op){
 const source=await d.read({action:'code.page_html',target:{pageId:op.target.pageId}}),inventory=(await d.page.evaluate(componentCodec,{source})).components,sole=inventory.length===1&&inventory[0].addressable?inventory[0]:null;
 if(op.target.componentId){const aliases=sole?.componentId===op.target.componentId&&(op.target.slot===undefined||sole.count===2&&['0','1'].includes(op.target.slot))?[Object.fromEntries(Object.entries(op.target).filter(([key])=>key!=='componentId'))]:[];return {target:op.target,aliases};}
 if(!sole||op.target.slot!==undefined&&sole.count!==2)return {target:op.target};return {target:{...op.target,componentId:sole.componentId},aliases:[op.target]};
}
export async function evaluateComponentCodec(page,codec,args,componentId){
 const selected=componentId?await inspectComponent(page,args.source,componentId):null;if(selected?.missing)throw new Error('Native Columns component is missing');
 const result=await page.evaluate(codec,{...args,source:selected?.fragment??args.source,variableCount:!!componentId});
 if(selected){result.signature={outside:selected.outside,component:result.signature};if(result.patched!==undefined)result.patched=args.source.slice(0,selected.start)+result.patched+args.source.slice(selected.end);}
 return result;
}
