import {columnSlotTarget} from './native-components.mjs';
import {preservationError} from './errors.mjs';
import {CargoComposer} from './compose.mjs';
import {equal} from './model.mjs';
const nativeId=/^[A-Z][0-9]+$/;
const mime={'.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
export class NativeMedia extends CargoComposer{
 async normalizeTarget(spec){
  await this.go(spec.pageId);const body=this.page.frameLocator('#client-frame').locator(`.page[id="${spec.pageId}"] bodycopy`),sets=body.locator('column-set');
  if(await sets.count()!==1)return {target:spec,aliases:[]};const set=sets.first(),id=await set.getAttribute('id');if(!id||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(id)||await body.locator(`[id="${id}"]`).count()!==1||await body.locator(':scope > column-set').count()!==1||await set.locator(':scope > column-unit').count()!==2)return {target:spec,aliases:[]};
  if(spec.componentId&&spec.componentId!==id)return {target:spec,aliases:[]};const legacy={pageId:spec.pageId,slot:spec.slot};return {target:{pageId:spec.pageId,componentId:id,slot:spec.slot},aliases:[legacy]};
 }
 async target(spec,page=this.page){
  columnSlotTarget.parse(spec);const body=page.frameLocator('#client-frame').locator(`.page[id="${spec.pageId}"] bodycopy`),sets=body.locator(spec.componentId?`:scope > column-set[id="${spec.componentId}"]`:'column-set');
  if(await sets.count()!==1||!spec.componentId&&await body.locator(':scope > column-set').count()!==1||spec.componentId&&await body.locator(`[id="${spec.componentId}"]`).count()!==1)throw new Error('Native media requires an unambiguous direct Columns component');
  const set=sets.first(),units=set.locator(':scope > column-unit'),slots=await units.evaluateAll(es=>es.map(e=>e.getAttribute('slot')));
  if(!slots.length||slots.length>12||slots.some((v,i)=>v!==String(i))||!slots.includes(spec.slot)||!spec.componentId&&slots.length!==2||await set.locator('column-set').count())throw new Error('Native media column ownership drifted');
  return {body,unit:units.locator(`xpath=self::*[@slot="${spec.slot}"]`)};
 }
 async value(spec,page=this.page){const {unit}=await this.target(spec,page);return unit.evaluate(el=>{
  const elements=[...el.children].filter(e=>e.tagName!=='BR'),text=[...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('');
  if(text.trim()||elements.some(e=>e.tagName!=='MEDIA-ITEM')||elements.length>1)throw new Error('Native image target contains other content; replacement refused');
  if(!elements.length)return null;const id=elements[0].getAttribute('hash');if(!/^[A-Z][0-9]+$/.test(id||''))throw new Error('Native image identity is unknown');return id;
 });}
 async readLibraryTarget(spec){if(!nativeId.test(spec.pageId)||spec.slot!==undefined)throw new Error('Invalid native library upload target');await this.go(spec.pageId);this.currentPageId=spec.pageId;await this.page.locator('button[tooltip="Images & Files"]').waitFor({state:'visible'});return null;}
 async readTarget(spec){await this.go(spec.pageId);this.currentPageId=spec.pageId;return this.value(spec);}
 async gallery(page=this.page){await page.locator('button[tooltip="Images & Files"]').click();await page.locator('.uiWindow[window-name="media"] input#file').waitFor({state:'attached'});}
 async upload(asset,capture,submitting){
  if(!this.currentPageId)throw new Error('Upload requires an observed managed target page');await this.gallery();
  const panel=this.page.locator('.uiWindow[window-name="media"]'),existing=panel.locator(`.thumb-image[data-image-src$=${JSON.stringify('/'+asset.name)}]`);
  if(await existing.count())throw new Error('Requested upload filename already exists without a captured identity; inspect before reuse');
  await submitting();this.actions++;await panel.locator('input#file').setInputFiles({name:asset.name,mimeType:mime[asset.name.slice(asset.name.lastIndexOf('.'))],buffer:asset.bytes});
  await existing.waitFor({state:'visible',timeout:30000});if(await existing.count()!==1)throw new Error('Uploaded filename is not unique');const id=await existing.getAttribute('data-hash');if(!nativeId.test(id))throw new Error('Uploaded native identity is invalid');await capture(id);
 }
 async verifyAsset(id){
  if(!nativeId.test(id)||!this.currentPageId)throw new Error('Invalid native upload identity/context');const probe=await this.context.newPage();probe.setDefaultTimeout(15000);
  try{for(let i=0;i<3;i++){await this.go(this.currentPageId,probe);await this.gallery(probe);const item=probe.locator(`.uiWindow[window-name="media"] .thumb-image[data-hash="${id}"]`);if(await item.count()===1)return;}throw new Error('Uploaded media identity did not persist in its native page library');}finally{await probe.close();}
 }
 async signature(spec,page=this.page){const {body}=await this.target(spec,page);return body.evaluate((el,target)=>{const set=target.componentId?[...el.children].find(e=>e.tagName==='COLUMN-SET'&&e.id===target.componentId):el.querySelector('column-set'),unit=[...set.children].find(e=>e.getAttribute('slot')===target.slot);const node=n=>{if(n===unit)return {tag:n.nodeName,attrs:[...n.attributes].map(a=>[a.name,a.value]).sort(),managedContents:true};if(n.nodeType===Node.TEXT_NODE)return {text:n.textContent};if(n.nodeType===Node.COMMENT_NODE)return {comment:n.textContent};return {tag:n.nodeName,attrs:[...n.attributes].map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])),children:[...n.childNodes].map(node)};};return [...el.childNodes].map(node);},spec);}
 async insert(spec,id){
  await this.readTarget(spec);if(await this.value(spec)!==null)throw new Error('Insertion target is no longer empty');const before=await this.signature(spec),{unit}=await this.target(spec);await unit.click();await this.gallery();const thumb=this.page.locator(`.uiWindow[window-name="media"] .thumb-image[data-hash="${id}"]`);await thumb.waitFor();
  const a=await thumb.boundingBox(),b=await unit.boundingBox();if(!a||!b||b.width<20||b.height<4)throw new Error('Image drag endpoints are not usable');
  // Native HTML5 pointer drag across Cargo's editor iframe. The sortable parent
  // marks itself aria-disabled; the observed image itself is draggable=true.
  if(await thumb.getAttribute('draggable')!=='true')throw new Error('Native image is not draggable');
  const x=b.x+Math.min(50,b.width*.1),y=b.y+b.height/2;let dropped=false;
  try{await this.page.mouse.move(a.x+a.width/2,a.y+a.height/2);await this.page.mouse.down();await this.page.mouse.move(a.x-12,a.y+12,{steps:5});await this.page.mouse.move(x,y,{steps:20});await this.page.mouse.move(x+1,y+1);this.actions++;await this.page.mouse.up();dropped=true;}finally{if(!dropped){await this.page.keyboard.press('Escape');await this.page.mouse.up();}}
  await unit.locator(`:scope > media-item[hash="${id}"]`).waitFor({state:'attached'});
  const probe=await this.context.newPage();probe.setDefaultTimeout(15000);
  try{for(let i=0;i<3;i++){await this.go(spec.pageId,probe);if(await this.value(spec,probe)!==id)continue;if(!equal(before,await this.signature(spec,probe)))throw preservationError('Image insertion changed neighboring content/layout; inspect before retry');return;}throw new Error('Native image insertion did not persist in independent reload');}finally{await probe.close();}
 }
}

// Page-local uploaded image inventory observed in Cargo's Images & Files menu.
// This is not a claim to enumerate the separate site-wide Library or Files pane.
export async function readNativeAssets(driver,pageId){
 if(!nativeId.test(pageId))throw new Error('Invalid native page identity');await driver.go(pageId);await driver.page.locator('button[tooltip="Images & Files"]').click();const panel=driver.page.locator('.uiWindow[window-name="media"]');await panel.locator('.image-picker').waitFor();
 const entries=await panel.locator('.thumb-image[data-hash]').evaluateAll(es=>es.map(e=>({id:e.getAttribute('data-hash'),thumbnailUrl:e.getAttribute('data-image-src'),originalUrl:e.closest('.frame')?.querySelector('a.open-new-window')?.getAttribute('href')})));
 if(entries.length>5000||new Set(entries.map(e=>e.id)).size!==entries.length)throw new Error('Native image inventory is duplicate or exceeds limit');
 for(const e of entries){if(!nativeId.test(e.id))throw new Error('Native image identity is invalid');e.filename=decodeURIComponent(new URL(e.originalUrl).pathname.split('/').at(-1));for(const key of ['thumbnailUrl','originalUrl']){const u=new URL(e[key]),videoThumbnail=key==='thumbnailUrl'&&/\.mp4$/i.test(e.filename)&&/\/i\/[A-Z][0-9]+\//.test(u.pathname);if(u.protocol!=='https:'||u.hostname!=='freight.cargo.site'||u.port||u.username||u.password||(!u.pathname.includes('/'+e.id+'/')&&!videoThumbnail))throw new Error('Native media URL does not match its image identity');}}
 return entries;
}
