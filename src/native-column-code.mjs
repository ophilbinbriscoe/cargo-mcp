import {evaluateComponentCodec} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {equal} from './model.mjs';

// Only documented structural attributes are patched. Source outside those
// attributes is retained verbatim; the live document is never mutated directly.
export function columnCodec({source,action,value}) {
 if(typeof source!=='string'||source.length>100000)throw new Error('Unsupported Columns source size');
 const body=new DOMParser().parseFromString(source,'text/html').body,sets=body.querySelectorAll('column-set');
 if(sets.length!==1||sets[0].parentElement!==body)throw new Error('Column attributes require one direct native component');
 const set=sets[0],units=[...set.children];
 if(!units.length||units.length>12||units.some((e,i)=>e.tagName!=='COLUMN-UNIT'||e.getAttribute('slot')!==String(i))||set.querySelectorAll('column-unit').length!==units.length)throw new Error('Ambiguous native Column identity');
 if(set.hasAttribute('units')&&set.getAttribute('units')!=='12')throw new Error('Only the native twelve-unit grid is supported');
 const widths=action!=='columns.mobile_stack';
 const observed=widths?{spans:units.map(e=>e.hasAttribute('span')?Number(e.getAttribute('span')):null)}:{stack:set.getAttribute('mobile-stack')!=='false',hideEmpty:set.getAttribute('mobile-hide-empty')!=='false'};
 const walk=n=>{if(n.nodeType===Node.TEXT_NODE)return {text:n.textContent};if(n.nodeType===Node.COMMENT_NODE)return {comment:n.textContent};return {tag:n.nodeName,attrs:[...n.attributes].filter(a=>!(widths&&units.includes(n)&&a.name==='span')&&!(!widths&&n===set&&['mobile-stack','mobile-hide-empty'].includes(a.name))).map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])),children:[...n.childNodes].map(walk)};};
 const signature=[...body.childNodes].map(walk);if(value===undefined)return {value:observed,signature};
 if(widths&&value.spans.length!==units.length)throw new Error('Widths must address every existing Column without changing count');
 const patch=(tag,name,v)=>{const attr=new RegExp('\\s'+name+'\\s*=\\s*("[^"]*"|\'[^\']*\')','gi'),matches=[...tag.matchAll(attr)];if(matches.length>1)throw new Error('Duplicate native Column attribute');if(v===null)return tag.replace(attr,'');return matches.length?tag.replace(attr,` ${name}="${v}"`):tag.replace(/>$/,` ${name}="${v}">`);};
 let patched=source;
 if(widths){const tags=[...source.matchAll(/<column-unit\b[^>]*>/gi)];if(tags.length!==units.length)throw new Error('Ambiguous Column source');for(let i=tags.length-1;i>=0;i--){const m=tags[i],next=patch(m[0],'span',value.spans[i]);patched=patched.slice(0,m.index)+next+patched.slice(m.index+m[0].length);}}
 else{const tags=[...source.matchAll(/<column-set\b[^>]*>/gi)];if(tags.length!==1)throw new Error('Ambiguous Column source');const m=tags[0],next=patch(patch(m[0],'mobile-stack',String(value.stack)),'mobile-hide-empty',String(value.hideEmpty));patched=source.slice(0,m.index)+next+source.slice(m.index+m[0].length);}
 return {value:observed,signature,patched};
}
const code=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
const decodeColumnCode=(d,source,op,value)=>evaluateComponentCodec(d.page,columnCodec,{source,action:op.action,value},op.target.componentId);
export async function readColumnCode(d,op){return (await decodeColumnCode(d,await d.read(code(op)),op)).value;}
export async function writeColumnCode(d,op,value){
 const source=await d.read(code(op)),before=await decodeColumnCode(d,source,op,value);
 if(await d.read(code(op))!==source)throw new Error('Page changed before Columns attribute write');
 let saved;try{saved=await d.write(code(op),before.patched);}catch(e){if(e.message!=='Native code.page_html did not persist after independent reload')throw e;const writer=d.page,probe=await d.context.newPage();try{d.page=probe;saved=await d.read(code(op));}finally{d.page=writer;await probe.close();}}
 const after=await decodeColumnCode(d,saved,op);if(!equal(value,after.value)||!equal(before.signature,after.signature))throw preservationError('Columns attribute persistence or neighboring source verification failed');return after.value;
}
