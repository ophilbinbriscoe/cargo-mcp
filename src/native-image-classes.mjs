import {preservationError} from './errors.mjs';
import {equal} from './model.mjs';

// Cargo documents assigning custom image classes through HTML. This patches
// only the selected native media tag; surrounding layout/content is opaque.
export function imageClassesCodec({source,assetId,classes}){
 if(typeof source!=='string'||source.length>100000||!/^[A-Z][0-9]+$/.test(assetId))throw new Error('Invalid image class source/identity');
 const parse=s=>new DOMParser().parseFromString(s,'text/html').body,body=parse(source),items=[...body.querySelectorAll('media-item')].filter(e=>e.getAttribute('hash')===assetId);
 if(items.length!==1)throw new Error('Image class target is missing or duplicated');
 const item=items[0],all=[...item.classList],authored=all.filter(c=>c!=='zoomable').sort();
 const walk=n=>n.nodeType===Node.TEXT_NODE?{text:n.textContent}:n.nodeType===Node.COMMENT_NODE?{comment:n.textContent}:{tag:n.nodeName,attrs:[...n.attributes].filter(a=>n!==item||a.name!=='class').map(a=>[a.name,a.value]).sort(([a],[b])=>a.localeCompare(b)),children:[...n.childNodes].map(walk)};
 const signature=[...body.childNodes].map(walk),result={value:{classes:authored},signature,zoomable:all.includes('zoomable')};if(classes===undefined)return result;
 if(classes.length>32||classes.some(c=>!/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/.test(c)||c==='zoomable')||new Set(classes).size!==classes.length)throw new Error('Unsupported custom class list');
 const candidates=[...source.matchAll(/<media-item\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)].filter(m=>parse(m[0]+'</media-item>').querySelector('media-item')?.getAttribute('hash')===assetId);
 if(candidates.length!==1)throw new Error('Ambiguous image tag source');
 const raw=candidates[0],attribute=/\sclass\s*=\s*("[^"]*"|'[^']*')/gi,found=[...raw[0].matchAll(attribute)];if(found.length>1)throw new Error('Duplicate native class attribute');
 const next=[...classes,...(result.zoomable?['zoomable']:[])].join(' '),replacement=next?' class="'+next+'"':'';
 const tag=found.length?raw[0].replace(attribute,replacement):raw[0].replace(/>$/,replacement+'>');result.patched=source.slice(0,raw.index)+tag+source.slice(raw.index+raw[0].length);return result;
}
const code=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
export async function readImageClasses(d,op){return (await d.page.evaluate(imageClassesCodec,{source:await d.read(code(op)),assetId:op.target.assetId})).value;}
export async function writeImageClasses(d,op,value){
 const source=await d.read(code(op)),before=await d.page.evaluate(imageClassesCodec,{source,assetId:op.target.assetId,classes:value.classes});
 if(await d.read(code(op))!==source)throw new Error('Page changed before image class write');
 let saved;try{saved=await d.write(code(op),before.patched);}catch(error){if(error.message!=='Native code.page_html did not persist after independent reload')throw error;const original=d.page,probe=await d.context.newPage();try{d.page=probe;saved=await d.read(code(op));}finally{d.page=original;await probe.close();}}
 const after=await d.page.evaluate(imageClassesCodec,{source:saved,assetId:op.target.assetId});if(!equal(after.value,value)||!equal(before.signature,after.signature)||before.zoomable!==after.zoomable)throw preservationError('Image class readback or neighboring content differs');return after.value;
}
