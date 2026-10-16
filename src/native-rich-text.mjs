import {columnSlotTarget,evaluateComponentCodec} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {z} from 'zod';
import {equal} from './model.mjs';
const safeLink=v=>v===v.trim()&&!/[\\\u0000-\u0020]/.test(v)&&(/^(https?:\/\/|mailto:|tel:)/i.test(v)||/^\/(?!\/)/.test(v)||v.startsWith('#'));
const nativeSlug=v=>/^[^\s\\/?#:\u0000-\u0020]+$/.test(v)&&!['.','..'].includes(v);
const Link=z.object({href:z.string().min(1).max(2000),newTab:z.boolean().default(false),navigation:z.literal('page').optional()}).strict().refine(v=>v.navigation==='page'?nativeSlug(v.href)&&!v.newTab:safeLink(v.href),'Unsupported link URL or native navigation options');
const Style=z.string().regex(/^(bodycopy|h[12]|\.[A-Za-z_][A-Za-z0-9_-]{0,79})$/),Alignment=z.enum(['left','center','right','justify']);
const Run=z.object({text:z.string().max(20000),bold:z.boolean().default(false),italic:z.boolean().default(false),underline:z.boolean().default(false),link:Link.nullable().default(null)}).strict();
export const RichText=z.object({paragraphs:z.array(z.object({runs:z.array(Run).max(100)}).strict()).min(1).max(100),list:z.enum(['bullet','number','lineated']).optional(),alignment:Alignment.optional(),style:Style.refine(v=>v!=='bodycopy','Omit style for Bodycopy').optional()}).strict().refine(v=>v.paragraphs.reduce((n,p)=>n+p.runs.reduce((a,r)=>a+r.text.length,0),0)<=20000,'Rich text exceeds 20000 characters').transform(v=>({...v,paragraphs:v.paragraphs.map(p=>{const runs=[];for(const run of p.runs){if(!run.text)continue;const prev=runs.at(-1);if(prev&&equal({...prev,text:''},{...run,text:''}))prev.text+=run.text;else runs.push({...run});}return {runs};})}));
const target=columnSlotTarget;
const formatting=z.object({bold:z.boolean(),italic:z.boolean(),underline:z.boolean()}).strict().partial().refine(v=>Object.keys(v).length>0,'At least one format property required');
const linkValue=z.object({link:Link.nullable()}).strict();
export const richTextContracts={
 'text.rich_edit':{target,value:RichText},'text.rich_read':{target,readOnly:true},'links.destinations':{target,readOnly:true},
 'text.format':{target,value:formatting},'text.align':{target,value:z.object({alignment:Alignment.nullable()}).strict()},'text.style_apply':{target,value:z.object({style:Style}).strict()},'text.list':{target,value:z.object({list:z.enum(['none','bullet','number','lineated'])}).strict()},
 'links.external':{target,value:linkValue},'links.email':{target,value:linkValue},'links.page':{target,value:linkValue},
 'links.remove':{target,value:linkValue}
};
export function richSemantic(value,op){
 const parsed=RichText.parse(value);if(op.action==='text.align')return {alignment:parsed.alignment??null};if(op.action==='text.style_apply')return {style:parsed.style??'bodycopy'};if(op.action==='text.list')return {list:parsed.list??'none'};const runs=parsed.paragraphs.flatMap(p=>p.runs);
 const uniform=key=>{const values=runs.map(r=>r[key]);if(values.some(v=>!equal(v,values[0])))throw new Error('Whole-column semantic action refuses mixed formatting or links');return values[0]??(key==='link'?null:false);};
 if(op.action==='text.format')return Object.fromEntries(Object.keys(op.value||op.expected||{bold:false,italic:false,underline:false}).map(key=>[key,uniform(key)]));
 const link=uniform('link');
 if(['links.external','links.email','links.remove','links.page'].includes(op.action))return {link};
 throw new Error('Unsupported rich-text semantic action');
}
export function transformRich(value,op,desired){
 const current=RichText.parse(value);richSemantic(current,op);
 if(!current.paragraphs.some(p=>p.runs.length))throw new Error('Whole-column formatting/linking requires nonempty text');
 if(op.action==='text.align'){if(desired.alignment===null)delete current.alignment;else current.alignment=desired.alignment;return RichText.parse(current);}
 if(op.action==='text.style_apply'){if(desired.style==='bodycopy')delete current.style;else current.style=desired.style;return RichText.parse(current);}
 if(op.action==='text.list'){if(desired.list==='none')delete current.list;else current.list=desired.list;return RichText.parse(current);}
 if(op.action==='links.remove'&&desired.link!==null)throw new Error('links.remove only accepts link:null for mutation; use a link creation action');
 if(op.action==='links.page'&&desired.link&&desired.link.navigation!=='page')throw new Error('Native page links require navigation:page and an observed relative page/Set slug');
 if(op.action==='links.external'&&desired.link&&!/^https?:\/\//i.test(desired.link.href))throw new Error('External links require HTTP(S)');
 if(op.action==='links.email'&&desired.link){if(!/^mailto:[^?]+$/i.test(desired.link.href)||desired.link.newTab||!z.email().safeParse(desired.link.href.slice(7)).success)throw new Error('Email links require simple mailto:address with newTab:false');}
 const updated={...current,paragraphs:current.paragraphs.map(p=>({runs:p.runs.map(run=>op.action==='text.format'?{...run,...desired}:{...run,link:desired.link})}))};
 return RichText.parse(updated);
}
// Runs only against a detached DOMParser document. No live-editor DOM mutation.
export function richCodec({source,slot,value,variableCount=false}){
 if(typeof source!=='string'||source.length>100000)throw new Error('Unsupported page source size');
 const parse=s=>new DOMParser().parseFromString(s,'text/html').body;
 const body=parse(source),sets=body.querySelectorAll('column-set'),units=body.querySelectorAll('column-unit');
 if(sets.length!==1||sets[0].parentElement!==body||(!variableCount?units.length!==2:units.length<1||units.length>12)||[...units].some((u,i)=>u.parentElement!==sets[0]||u.getAttribute('slot')!==String(i)))throw new Error('Rich text requires exactly one direct two-column native layout');
 const unit=units[Number(slot)];if(!unit)throw new Error('Requested native Column slot is missing');
 const read=el=>{
  const base={bold:false,italic:false,underline:false,link:null};
  const runs=(nodes,marks)=>{const result=[];for(const n of nodes){if(n.nodeType===Node.TEXT_NODE){result.push({text:n.textContent,...marks});continue;}if(n.nodeType!==Node.ELEMENT_NODE)throw new Error('Unsupported rich-text node');const tag=n.tagName;if(!['BR','B','STRONG','I','EM','U','A'].includes(tag))throw new Error(`Unsupported rich-text element ${tag}`);const allowed=tag==='A'?['href','target','rel']:[];if([...n.attributes].some(a=>!allowed.includes(a.name)))throw new Error('Unsupported rich-text attributes');if(tag==='BR'){result.push({text:'\n',...marks});continue;}const next={...marks};if(['B','STRONG'].includes(tag))next.bold=true;if(['I','EM'].includes(tag))next.italic=true;if(tag==='U')next.underline=true;if(tag==='A'){if(marks.link||!n.hasAttribute('href')||!['','_self','_blank'].includes(n.getAttribute('target')||'')||(n.getAttribute('rel')||'').split(/\s+/).filter(Boolean).some(x=>!['noopener','noreferrer','history'].includes(x)))throw new Error('Unsupported link structure');const rel=(n.getAttribute('rel')||'').split(/\s+/).filter(Boolean);if(rel.includes('history')&&(rel.length!==1||n.hasAttribute('target')))throw new Error('Unsupported native page link attributes');next.link={href:n.getAttribute('href'),newTab:n.getAttribute('target')==='_blank',...(rel.includes('history')?{navigation:'page'}:{})};}result.push(...runs(n.childNodes,next));}return result;};
  const significant=[...el.childNodes].filter(n=>n.nodeType!==Node.TEXT_NODE||n.textContent.trim());
  if(significant.length===1&&significant[0].nodeName==='DIV'){
   const div=significant[0];if(div.attributes.length!==1||!div.hasAttribute('style')||div.style.length!==1||div.style[0]!=='text-align'||div.style.getPropertyPriority('text-align')||!['left','center','right','justify'].includes(div.style.textAlign))throw new Error('Unsupported alignment wrapper');const nested=read(div);if(nested.alignment)throw new Error('Nested text alignment is unsupported');return {...nested,alignment:div.style.textAlign};
  }
  const styleOf=el=>el.tagName==='H1'?'h1':el.tagName==='H2'?'h2':el.tagName==='SPAN'&&el.attributes.length===1&&el.hasAttribute('class')&&/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/.test(el.className)?'.'+el.className:null;
  const paragraph=el=>{let style=styleOf(el);if(['H1','H2'].includes(el.tagName)&&el.attributes.length)throw new Error('Unsupported heading attributes');let nodes=el.childNodes;const visible=[...nodes].filter(n=>n.nodeType!==Node.TEXT_NODE||n.textContent.trim());if(!style&&visible.length===1&&visible[0].nodeType===Node.ELEMENT_NODE&&styleOf(visible[0])){const child=visible[0];if([...nodes].some(n=>n!==child&&n.textContent))throw new Error('Text outside a style wrapper cannot be discarded');style=styleOf(child);if(['H1','H2'].includes(child.tagName)&&child.attributes.length)throw new Error('Unsupported heading attributes');nodes=child.childNodes;}return {runs:runs(nodes,base),style};};
  const finish=(items,extra={})=>{const parsed=items.map(paragraph),styles=parsed.map(p=>p.style);if(styles.some(style=>style!==styles[0]))throw new Error('Mixed paragraph text styles are unsupported');return {...extra,...(styles[0]?{style:styles[0]}:{}),paragraphs:parsed.map(p=>({runs:p.runs}))};};
  const lists=[...el.children].filter(e=>['UL','OL'].includes(e.tagName));
  if(lists.length){const list=lists[0];if(lists.length!==1||significant.some(n=>n!==list)||[...list.attributes].some(a=>a.name!=='class'||a.value!=='lineated')||list.tagName==='OL'&&list.attributes.length)throw new Error('Mixed or unsupported list structure');
   const items=[...list.children];if(!items.length||[...list.childNodes].some(n=>n.nodeType===Node.TEXT_NODE?n.textContent.trim():n.nodeType!==Node.ELEMENT_NODE||n.tagName!=='LI')||items.some(li=>li.attributes.length))throw new Error('Unsupported list items');return finish(items,{list:list.tagName==='OL'?'number':list.className==='lineated'?'lineated':'bullet'});}
  const ps=[...el.children].filter(e=>['P','H1','H2'].includes(e.tagName));if(!ps.length)return finish([el]);
  if(significant.some(n=>n.nodeType!==Node.ELEMENT_NODE||!['P','H1','H2'].includes(n.tagName))||ps.some(p=>p.attributes.length))throw new Error('Mixed or styled paragraph structure is unsupported');return finish(ps);
 };
 const observed=read(unit),signature=(()=>{const clone=body.cloneNode(true);clone.querySelectorAll('column-unit')[Number(slot)].replaceChildren(clone.ownerDocument.createTextNode('__MANAGED_RICH_TEXT__'));return clone.innerHTML;})();
 if(value===undefined)return {value:observed,signature};
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const inner=value.paragraphs.map(p=>p.runs.map(r=>{let s=esc(r.text).replaceAll('\n','<br>');if(r.bold)s='<strong>'+s+'</strong>';if(r.italic)s='<em>'+s+'</em>';if(r.underline)s='<u>'+s+'</u>';if(r.link)s='<a href="'+esc(r.link.href)+'"'+(r.link.navigation==='page'?' rel="history"':r.link.newTab?' rel="noopener noreferrer" target="_blank"':'')+'>'+s+'</a>';return s;}).join(''));
 let html=inner.map(text=>{const style=value.style;if(value.list){if(style)text=style.startsWith('.')?'<span class="'+style.slice(1)+'">'+text+'</span>':'<'+style+'>'+text+'</'+style+'>';return '<li>'+text+'</li>';}if(style&&!style.startsWith('.'))return '<'+style+'>'+text+'</'+style+'>';if(style)text='<span class="'+style.slice(1)+'">'+text+'</span>';return '<p>'+text+'</p>';}).join('');
 if(value.list){const tag=value.list==='number'?'ol':'ul';html='<'+tag+(value.list==='lineated'?' class="lineated"':'')+'>'+html+'</'+tag+'>';}if(value.alignment)html='<div style="text-align: '+value.alignment+';">'+html+'</div>';
 const candidates=[...source.matchAll(/<column-unit\b[^>]*>([\s\S]*?)<\/column-unit\s*>/gi)].filter(m=>{const frag=parse(m[0]),u=frag.querySelector('column-unit');return u?.getAttribute('slot')===slot;});
 if(candidates.length!==1)throw new Error('Ambiguous native column source; no replacement attempted');const match=candidates[0],open=match[0].indexOf('>')+1,start=match.index+open,end=start+match[1].length,patched=source.slice(0,start)+html+source.slice(end);
 const check=parse(patched),checkUnits=check.querySelectorAll('column-unit');if(checkUnits.length!==units.length)throw new Error('Column patch changed native structure');const patchedValue=read(checkUnits[Number(slot)]);checkUnits[Number(slot)].replaceChildren(check.ownerDocument.createTextNode('__MANAGED_RICH_TEXT__'));if(check.innerHTML!==signature)throw new Error('Column patch would change neighboring source');return {value:observed,signature,patched,patchedValue};
}
export async function decodeRich(page,source,slot,value,componentId){const r=await evaluateComponentCodec(page,richCodec,{source,slot,value:value===undefined?undefined:RichText.parse(value)},componentId);r.value=RichText.parse(r.value);if(r.patchedValue)r.patchedValue=RichText.parse(r.patchedValue);if(componentId)r.signature=JSON.stringify(r.signature);return r;}
const codeOp=op=>({action:'code.page_html',target:{pageId:op.target.pageId}});
export async function nativeLinkOptions(d,op){
 await d.go(op.target.pageId);const body=d.page.frameLocator('#client-frame').locator(`.page[id="${op.target.pageId}"] bodycopy`),unit=body.locator(`${op.target.componentId?':scope > column-set[id="'+op.target.componentId+'"] > ':''}column-unit[slot="${op.target.slot}"]`);if(await unit.count()!==1)throw new Error('Native link destination inspection requires one explicit Column');
 const paragraphs=unit.locator('p,h1,h2,li'),selection=await paragraphs.count()?paragraphs.first():unit;await selection.click({clickCount:3});
 if(!await unit.evaluate(e=>{const s=getSelection();return !!s?.toString().trim()&&e.contains(s.anchorNode)&&e.innerText.includes(s.toString().trim());}))throw new Error('Native link destination inspection requires a nonempty selectable text paragraph');
 const linkButton=d.page.locator('button[button-command="link"][button-state="available"]');await linkButton.waitFor({state:'visible'});await linkButton.click();const options=d.page.locator('.uiWindow[window-name="link"] select[name="internal_page"]');await options.waitFor({state:'attached'});
 const result=await options.locator('option').evaluateAll(es=>es.filter(e=>e.value!=='default').map(e=>({href:e.value,title:e.getAttribute('display-text')||e.textContent.trim()})));
 if(result.length>5000||new Set(result.map(r=>r.href)).size!==result.length||result.some(r=>!nativeSlug(r.href)||r.title.length>500))throw new Error('Native destination inventory is ambiguous or unsupported');return result;
}
export async function readRichTextAction(d,op){if(op.action==='links.destinations')return nativeLinkOptions(d,op);const value=(await decodeRich(d.page,await d.read(codeOp(op)),op.target.slot,undefined,op.target.componentId)).value;return ['text.rich_read','text.rich_edit'].includes(op.action)?value:richSemantic(value,op);}
export async function writeRichTextAction(d,op,value){
 const source=await d.read(codeOp(op)),current=await decodeRich(d.page,source,op.target.slot,undefined,op.target.componentId),semantic=op.action!=='text.rich_edit',desired=semantic?transformRich(current.value,op,richTextContracts[op.action].value.parse(value)):RichText.parse(value),before=await decodeRich(d.page,source,op.target.slot,desired,op.target.componentId);
 if(equal(before.value,desired))return semantic?richSemantic(desired,op):desired;
 const nativeLinks=[...new Set(desired.paragraphs.flatMap(p=>p.runs).filter(r=>r.link?.navigation==='page').map(r=>r.link.href))];if(nativeLinks.length){const options=await nativeLinkOptions(d,op);if(nativeLinks.some(href=>!options.some(option=>option.href===href)))throw new Error('Native page/Set link destination is absent from the observed Link menu');}
 if(desired.style){const styles=await d.read({action:'styles.list',target:{}});if(!styles.some(style=>style.id===desired.style))throw new Error('Desired native text style does not exist in this site');}
 if(!equal(before.patchedValue,desired))throw new Error('Rich-text serialization changed meaning');
 if(await d.read(codeOp(op))!==source)throw new Error('Page changed before rich-text write; no replacement attempted');
 let saved;try{saved=await d.write(codeOp(op),before.patched);}catch(error){if(error.message!=='Native code.page_html did not persist after independent reload')throw error;
  // Cargo may canonicalize anchor attribute order; accept only equivalent target
  // semantics and unchanged neighbors from a fresh independent read, never retry.
  const writer=d.page,probe=await d.context.newPage();probe.setDefaultTimeout(15000);try{d.page=probe;saved=await d.read(codeOp(op));}finally{d.page=writer;await probe.close();}
 }const after=await decodeRich(d.page,saved,op.target.slot,undefined,op.target.componentId);
 if(!equal(after.value,desired)||after.signature!==before.signature)throw preservationError('Rich-text reload verification failed; inspect pending action');return semantic?richSemantic(after.value,op):after.value;
}
