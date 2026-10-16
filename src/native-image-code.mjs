import {evaluateComponentCodec} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {equal} from './model.mjs';
import {readNativeAssets} from './native-media.mjs';
// Parse and patch a detached document only; persistence uses Cargo's Code View UI.
export function imageCodec({source,target,action,changes,variableCount=false}){
 if(typeof source!=='string'||source.length>100000)throw new Error('Unsupported page source size');
 const parse=s=>new DOMParser().parseFromString(s,'text/html').body,body=parse(source),sets=body.querySelectorAll('column-set'),units=body.querySelectorAll('column-unit');
 if(sets.length!==1||sets[0].parentElement!==body||(!variableCount&&units.length!==2)||!units.length||units.length>12||[...units].some((u,i)=>u.parentElement!==sets[0]||u.getAttribute('slot')!==String(i)))throw new Error('Native image code actions require one direct two-column layout');
 let item,slot=target.slot;
 if(target.assetId){const matches=[...body.querySelectorAll('media-item')].filter(e=>e.getAttribute('hash')===target.assetId);if(matches.length!==1)throw new Error('Native image identity is missing or duplicated');item=matches[0];slot=item.parentElement?.getAttribute('slot');if(![...units].some(u=>u.getAttribute('slot')===slot))throw new Error('Native image is not a direct owned Column child');}
 const unit=units[Number(slot)],images=unit?.querySelectorAll('media-item');if(!unit||images.length!==1||images[0].parentElement!==unit||[...unit.childNodes].some(n=>n.nodeType===Node.TEXT_NODE?n.textContent.trim():n!==images[0]&&n.nodeName!=='BR'))throw new Error('Native image slot contains unsupported or ambiguous content');item=images[0];
 const assetId=item.getAttribute('hash');if(!/^[A-Z][0-9]+$/.test(assetId||''))throw new Error('Unsupported native media identity');
 const value={assetId},size={mode:item.getAttribute('limit-by')||'width',scale:(item.getAttribute('scale')||'100%').replace(/%$/,'')};
 const omit=action==='images.replace'?['hash']:['scale','limit-by'];
 const walk=n=>{if(n.nodeType===Node.TEXT_NODE)return {text:n.textContent};if(n.nodeType===Node.COMMENT_NODE)return {comment:n.textContent};return {tag:n.nodeName,attrs:[...n.attributes].filter(a=>n!==item||!omit.includes(a.name)).map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])),children:[...n.childNodes].map(walk)};};
 const signature=[...body.childNodes].map(walk),assetOccurrences=[...body.querySelectorAll('media-item')].filter(e=>e.getAttribute('hash')===assetId).length,result={value,size,slot,signature,assetOccurrences};if(!changes)return result;
 if(Object.keys(changes).some(k=>!omit.includes(k)))throw new Error('Unsupported native image attribute patch');
 const rawUnits=[...source.matchAll(/<column-unit\b[^>]*>([\s\S]*?)<\/column-unit\s*>/gi)].filter(m=>parse(m[0]).querySelector('column-unit')?.getAttribute('slot')===slot);if(rawUnits.length!==1)throw new Error('Ambiguous native Column source');
 const match=rawUnits[0],rawImages=[...match[1].matchAll(/<media-item\b[^>]*>/gi)];if(rawImages.length!==1)throw new Error('Ambiguous native media source');const raw=rawImages[0],node=parse(raw[0]+'</media-item>').querySelector('media-item');if(node?.getAttribute('hash')!==assetId)throw new Error('Native source identity differs from selected image');
 let tag=raw[0];for(const [name,value]of Object.entries(changes)){if(!/^[A-Za-z0-9.%_-]+$/.test(value))throw new Error('Unsupported image attribute value');const re=new RegExp('\\s'+name+'\\s*=\\s*("[^"]*"|\'[^\']*\')','gi'),found=[...tag.matchAll(re)];if(found.length>1)throw new Error('Duplicate image attribute');tag=found.length?tag.replace(re,' '+name+'="'+value+'"'):tag.replace(/>$/,' '+name+'="'+value+'">');}
 const start=match.index+match[0].indexOf('>')+1+raw.index;result.patched=source.slice(0,start)+tag+source.slice(start+raw[0].length);return result;
}
const codeOp=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
async function decodeImage(d,op,source,changes){
 let componentId=op.target.componentId;
 if(!componentId&&op.target.assetId)componentId=await d.page.evaluate(({source,id})=>{const body=new DOMParser().parseFromString(source,'text/html').body,items=[...body.querySelectorAll('media-item')].filter(e=>e.getAttribute('hash')===id);if(items.length!==1)throw new Error('Native image identity is missing or duplicated');const set=items[0].parentElement?.parentElement;return set?.tagName==='COLUMN-SET'&&set.parentElement===body?set.id||undefined:undefined;},{source,id:op.target.assetId});
 const result=await evaluateComponentCodec(d.page,imageCodec,{source,target:op.target,action:op.action,changes},componentId);
 result.assetOccurrences=await d.page.evaluate(({source,id})=>[...new DOMParser().parseFromString(source,'text/html').body.querySelectorAll('media-item')].filter(e=>e.getAttribute('hash')===id).length,{source,id:result.value.assetId});
 if(componentId)result.componentId=componentId;return result;
}
export async function inspectImageCode(d,op,source){return decodeImage(d,op,source??await d.read(codeOp(op)));}
export async function resolveMediaTarget(d,op){if(op.action!=='images.size'||!op.target.assetId)return op.target;const observed=await inspectImageCode(d,op);return {pageId:op.target.pageId,...(observed.componentId?{componentId:observed.componentId}:{}),slot:observed.slot};}
export async function readImageCode(d,op){const observed=await inspectImageCode(d,op);return op.action==='images.replace'?observed.value:observed.size;}
export async function writeImageCode(d,op,value){
 if(op.action==='images.replace'){const assets=await readNativeAssets(d,op.target.pageId);const replacement=assets.find(a=>a.id===value.assetId);if(!replacement)throw new Error('Replacement image is not present in the native page-local asset gallery');if(!/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(replacement.filename))throw new Error('Replacement asset is not a supported native image file');}
 const source=await d.read(codeOp(op)),changes=op.action==='images.replace'?{hash:value.assetId}:{'limit-by':value.mode,scale:/[a-z%]/i.test(value.scale)?value.scale:value.scale+'%'};
 const before=await decodeImage(d,op,source,changes),next=await inspectImageCode(d,op,before.patched),desired=op.action==='images.replace'?next.value:next.size;
 if(!equal(desired,value)||!equal(before.signature,next.signature))throw new Error('Image patch would change unsupported content');
 if(await d.read(codeOp(op))!==source)throw new Error('Page changed before native image patch');
 let saved;try{saved=await d.write(codeOp(op),before.patched);}catch(e){if(e.message!=='Native code.page_html did not persist after independent reload')throw e;const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);try{d.page=probe;saved=await d.read(codeOp(op));}finally{d.page=writer;await probe.close();}}
 const after=await inspectImageCode(d,op,saved);if(!equal(value,op.action==='images.replace'?after.value:after.size)||!equal(before.signature,after.signature))throw preservationError('Native image patch failed semantic reload or neighbor preservation');return op.action==='images.replace'?after.value:after.size;
}
