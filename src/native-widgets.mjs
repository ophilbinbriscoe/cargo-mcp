import {marqueeSettingsContracts,readMarqueeSettings,writeMarqueeSettings} from './native-marquee.mjs';
import {columnSlotTarget,evaluateComponentCodec} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {z} from 'zod';
import {equal} from './model.mjs';
const target=columnSlotTarget;
const zone=z.string().min(1).max(100).refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true;}catch{return false;}},'Unsupported timezone').nullable();
const clock=z.object({timezone:zone.default(null),format:z.string().min(1).max(500),twentyFourHour:z.boolean(),padHour:z.boolean()}).strict();
const marquee=z.object({text:z.string().max(20000),direction:z.literal('horizontal'),height:z.string().regex(/^\d+(?:\.\d+)?(?:px|vh|vw|rem|em|%)$/),interactive:z.boolean()}).strict();
export const widgetContracts={
 'clock.create':{target,value:clock,expected:clock.nullable()},
 'clock.zone':{target,value:z.object({timezone:zone}).strict()},
 'clock.format':{target,value:clock.omit({timezone:true})},
 'marquee.create':{target,value:marquee,expected:marquee.nullable()},
 'marquee.content':{target,value:marquee.pick({text:true})},
 ...marqueeSettingsContracts
};
// Native element names/attributes are observed in Cargo's public documentation.
// This codec reads a detached source document, never mutates the live editor DOM.
export function widgetCodec({source,slot,action,value,variableCount=false}){
 const parse=s=>new DOMParser().parseFromString(s,'text/html').body,body=parse(source),sets=body.querySelectorAll('column-set'),units=body.querySelectorAll('column-unit');
 if(sets.length!==1||sets[0].parentElement!==body||(!variableCount?units.length!==2:units.length<1||units.length>12)||[...units].some((u,i)=>u.parentElement!==sets[0]||u.getAttribute('slot')!==String(i)))throw new Error('Widget requires one direct two-column native layout');
 const unit=units[Number(slot)];if(!unit)throw new Error('Requested native Column slot is missing');const nodes=[...unit.childNodes].filter(n=>n.nodeType!==Node.TEXT_NODE||n.textContent.trim()).filter(n=>n.nodeName!=='BR'),kind=action.split('.')[0];
 const attrs=(el,allowed)=>{if([...el.attributes].some(a=>!allowed.includes(a.name)))throw new Error('Widget contains unsupported attributes; replacement refused');};
 const bool=(el,name)=>el.getAttribute(name)==='true';
 let current=null;
 if(nodes.length){if(nodes.length!==1||nodes[0].nodeType!==Node.ELEMENT_NODE)throw new Error('Widget target contains other content');const el=nodes[0];
  if(kind==='clock'){if(el.tagName!=='DIGITAL-CLOCK')throw new Error('Target is not a native clock');attrs(el,['timezone','value','twentyfour-hour','pad-hour','style']);if(el.hasAttribute('style')&&el.getAttribute('style').replaceAll(' ','')!=='display:inline-block;')throw new Error('Custom clock styling is unsupported');if(el.childNodes.length)throw new Error('Clock source contains unexpected children');current={timezone:el.getAttribute('timezone'),format:el.getAttribute('value')??'{hour}:{minute}:{second}',twentyFourHour:bool(el,'twentyfour-hour'),padHour:bool(el,'pad-hour')};}
  else{if(el.tagName!=='MARQUEE-SET')throw new Error('Target is not a native marquee');attrs(el,['direction','height','pointer-interaction','speed']);if(el.hasAttribute('speed')&&(!el.getAttribute('speed').trim()||!Number.isFinite(Number(el.getAttribute('speed')))))throw new Error('Invalid marquee speed');const inners=el.querySelectorAll(':scope > marquee-inner');if(inners.length!==1||[...el.childNodes].some(n=>n!==inners[0]&&(n.nodeType!==Node.TEXT_NODE||n.textContent.trim())))throw new Error('Unsupported marquee content');const inner=inners[0];attrs(inner,['slot']);if(inner.getAttribute('slot')!=='contents'||[...inner.childNodes].some(n=>n.nodeType!==Node.TEXT_NODE))throw new Error('Marquee contains rich/media content; plain-text operation refused');current={text:inner.textContent,direction:el.getAttribute('direction')??'horizontal',height:el.getAttribute('height')??'70vh',interactive:bool(el,'pointer-interaction'),...(el.hasAttribute('speed')?{speed:el.getAttribute('speed')}:{})};}
 }
 if(!current&&!action.endsWith('.create'))throw new Error('Native widget does not exist');
 const project=v=>v===null?null:action.endsWith('.create')?(kind==='marquee'?{text:v.text,direction:v.direction,height:v.height,interactive:v.interactive}:v):action==='clock.zone'?{timezone:v.timezone}:action==='clock.format'?{format:v.format,twentyFourHour:v.twentyFourHour,padHour:v.padHour}:action==='marquee.content'?{text:v.text}:{direction:v.direction,height:v.height,interactive:v.interactive};
 const signature=(()=>{const clone=body.cloneNode(true);clone.querySelectorAll('column-unit')[Number(slot)].replaceChildren(clone.ownerDocument.createTextNode('__WIDGET__'));return clone.innerHTML;})();
 if(value===undefined)return {value:project(current),signature};
 const desired={...current,...value},esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const html=kind==='clock'?`<digital-clock${desired.timezone===null?'':` timezone="${esc(desired.timezone)}"`} value="${esc(desired.format)}" twentyfour-hour="${desired.twentyFourHour}" pad-hour="${desired.padHour}" style="display: inline-block;"></digital-clock>`:`<marquee-set direction="${desired.direction}" height="${desired.height}" pointer-interaction="${desired.interactive}"${desired.speed===undefined?'':` speed="${esc(desired.speed)}"`}><marquee-inner slot="contents">${esc(desired.text)}</marquee-inner></marquee-set>`;
 const matches=[...source.matchAll(/<column-unit\b[^>]*>([\s\S]*?)<\/column-unit\s*>/gi)].filter(m=>parse(m[0]).querySelector('column-unit')?.getAttribute('slot')===slot);if(matches.length!==1)throw new Error('Ambiguous Column source');const match=matches[0],start=match.index+match[0].indexOf('>')+1;
 return {value:project(current),signature,patched:source.slice(0,start)+html+source.slice(start+match[1].length)};
}
async function decode(d,source,op,value){return evaluateComponentCodec(d.page,widgetCodec,{source,slot:op.target.slot,action:op.action,value},op.target.componentId);}
const code=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
export async function readWidget(d,op){if(op.action==='marquee.settings')return readMarqueeSettings(d,op);const result=await decode(d,await d.read(code(op)),op);return result.value===null?null:widgetContracts[op.action].value.parse(result.value);}
export async function writeWidget(d,op,value){
 if(op.action==='marquee.settings')return writeMarqueeSettings(d,op,value);
 const source=await d.read(code(op)),before=await decode(d,source,op,value);if(await d.read(code(op))!==source)throw new Error('Page changed before widget write');let saved;
 try{saved=await d.write(code(op),before.patched);}catch(e){if(e.message!=='Native code.page_html did not persist after independent reload')throw e;const writer=d.page,probe=await d.context.newPage();try{d.page=probe;saved=await d.read(code(op));}finally{d.page=writer;await probe.close();}}
 const after=await decode(d,saved,op);if(!equal(after.value,value)||!equal(after.signature,before.signature))throw preservationError('Widget semantic persistence or neighboring content verification failed');return after.value;
}
