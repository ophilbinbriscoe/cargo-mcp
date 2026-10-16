import {observeStable} from './remote.mjs';
import {preservationError} from './errors.mjs';
import {NativeFiles} from './native-files.mjs';
import {NativeActions} from './native-actions.mjs';
import {openFontPicker,inventoryFonts} from './native-fonts.mjs';
import {nativeFileURL} from './files.mjs';
import {equal,hash} from './model.mjs';
function source(font,name){
 if(font.source!=='custom'||font.fontFaces?.length!==1)throw new Error('Imported font has no unique native font-face source');
 const urls=[...font.fontFaces[0].matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m=>nativeFileURL(m[1]));if(urls.length!==1||decodeURIComponent(new URL(urls[0]).pathname.split('/').at(-1))!==name)throw new Error('Registered font source does not match uploaded filename');return urls[0];
}
export function uploadedFont(inventory,filename){
 const matches=inventory.fonts.filter(font=>font.source==='custom'&&font.fontFaces?.some(face=>[...face.matchAll(/url\(["']?([^"')]+)["']?\)/g)].some(match=>{try{return decodeURIComponent(new URL(match[1]).pathname.split('/').at(-1))===filename;}catch{return false;}})));
 if(matches.length>1)throw new Error('Uploaded native font source is ambiguous');
 if(!matches.length)return null;
 return {font:matches[0],url:source(matches[0],filename)};
}
async function typography(d,styleId){const out={};for(const key of ['font-size','line-height','letter-spacing'])out[key]=await d.page.locator(`input[id=${JSON.stringify('scrubber/'+styleId+','+key)}]`).inputValue();return out;}
export class NativeFontUpload extends NativeActions{
 async fontInventory(styleId){return inventoryFonts(await openFontPicker(this,styleId));}
 async assertNew(name,filename,styleId){const inventory=await this.fontInventory(styleId);if(inventory.fonts.some(f=>f.name===name))throw new Error('Native font name already exists without a captured identity');const library=new NativeFiles(this.config);Object.assign(library,{page:this.page,context:this.context,site:this.site,homeId:this.homeId});await library.assertNew(filename);}
 async prepare(entry){
  await this.assertNew(entry.metadata.name,entry.name,entry.styleId);const picker=await openFontPicker(this,entry.styleId);this.before={selected:(await inventoryFonts(picker)).selected,typography:await typography(this,entry.styleId)};
  await picker.getByText('Custom',{exact:true}).click();await picker.locator('.custom-add').click();const wizard=this.page.locator('.uiWindow[window-name="custom-font-wizard"]');await wizard.waitFor({state:'visible'});await wizard.locator('input[type=file]').setInputFiles({name:entry.name,mimeType:'font/woff',buffer:entry.bytes});await wizard.locator('button[type=submit]:not([disabled])').waitFor({state:'visible',timeout:30000});
 }
 async submit(entry,capture){
  if(!this.before)throw new Error('Font registration was not prepared');this.actions++;const wizard=this.page.locator('.uiWindow[window-name="custom-font-wizard"]');await wizard.locator('button[type=submit]').click();await wizard.waitFor({state:'hidden',timeout:45000});
  const {inventory,match}=await observeStable(async()=>{const inventory=await this.fontInventory(entry.styleId);return {inventory,match:uploadedFont(inventory,entry.name)};},{accept:sample=>!!sample.match,message:'Registered native font source is still loading'});const {font,url}=match;await capture({fontId:font.id,name:font.name,family:font.family,url,fontFaces:font.fontFaces,selected:this.before.selected,typography:this.before.typography});
  if(inventory.selected!==this.before.selected||!equal(await typography(this,entry.styleId),this.before.typography))throw preservationError('Font registration unexpectedly changed the selected text style');
 }
 async verify(entry){
  const previous=this.page,probe=await this.context.newPage();probe.setDefaultTimeout(15000);try{this.page=probe;const inventory=await this.fontInventory(entry.styleId),font=inventory.fonts.find(f=>f.id===entry.identity.fontId);if(!font||font.name!==entry.identity.name||source(font,entry.name)!==entry.identity.url||!equal(font.fontFaces,entry.identity.fontFaces))throw new Error('Captured native font identity was removed or replaced');
   if(entry.phase!=='verified'&&(inventory.selected!==entry.identity.selected||!equal(await typography(this,entry.styleId),entry.identity.typography)))throw preservationError('Staging text style changed during font registration; inspect before acknowledging');
   // Public uploaded asset readback binds the native CSS source to the exact
   // manifest bytes, rather than trusting a reusable font family/name alone.
   const response=await this.context.request.get(entry.identity.url,{timeout:30000});if(!response.ok())throw new Error('Native font source is unavailable');if(Number(response.headers()['content-length']||0)>10000000)throw new Error('Native font source exceeds its bound');const bytes=await response.body();if(bytes.length>10000000||hash(bytes)!==entry.sha256)throw new Error('Native font source bytes differ from the captured upload');
  }finally{this.page=previous;await probe.close();}
 }
}
