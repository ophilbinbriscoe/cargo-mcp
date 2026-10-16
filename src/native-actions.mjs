import {actionComparable} from './html-source.mjs';
import {normalizeComponentTarget} from './native-components.mjs';
import {galleryContracts,readGallery,writeGallery} from './native-galleries.mjs';
import {slideshowContracts,readSlideshow,writeSlideshow} from './native-slideshow.mjs';
import {fontActionContracts,readFontAction,writeFontAction} from './native-fonts.mjs';
import {pageBehaviorContracts,readPageBehavior,writePageBehavior} from './native-page-behavior.mjs';
import {inspectImageCode} from './native-image-code.mjs';
import {videoContracts,readVideo,writeVideo} from './native-video.mjs';
import {widgetContracts,readWidget,writeWidget} from './native-widgets.mjs';
import {richTextContracts,readRichTextAction,writeRichTextAction} from './native-rich-text.mjs';
import {mediaActionContracts,readMediaAction,writeMediaAction} from './native-media-actions.mjs';
import {columnContracts,readColumns,writeColumns} from './native-columns.mjs';
import {readNativeAssets} from './native-media.mjs';
import { CargoComposer } from './compose.mjs';
import { treeContracts, readTreeAction, writeTreeAction } from './native-tree.mjs';
import { settingDefinitions } from './setting-contracts.mjs';
import { equal } from './model.mjs';

const selector = (attribute, value) => `[${attribute}=${JSON.stringify(value)}]`;
export const layoutFields = {
 'layout.border':{width:['scrubber/',' .page-content,border-width'],radius:['scrubber/',' .page-content,border-radius']},
 'layout.shadow':{offset:['scrubber/boxshadow-offset',null,'raw'],blur:['scrubber/boxshadow-blur-radius',null,'raw'],spread:['scrubber/boxshadow-spread-radius',null,'raw'],inset:['checkbox/boxshadow-inset',null,'checkbox']},
 'layout.width': {width:['scrubber/',' .page-layout,max-width'],position:['radio/','page-justify-content/','radio']},
 'layout.padding':{padding:['scrubber/',' .page-content,padding']},
 'layout.inset':{inset:['scrubber/',' .page-layout,padding']},
 'layout.alignment':{alignment:['radio/',' page-content-text-align/','radio']},
 'layout.height':{fullHeight:['checkbox/isFullHeight',null,'checkbox'],vertical:['radio/',' page-content-align-items/','radio']}
};
export const commerceFields = {
 'commerce.units':{units:'shop:unit_system'},'commerce.currency':{currency:'shop:currency'},
 'commerce.information':{name:'shop:shop_name',email:'shop:shop_email',phone:'shop:shop_phone',country:'shop:shop_country',address:'shop:shop_address1',address2:'shop:shop_address2',city:'shop:shop_city',region:'shop:shop_state',postalCode:'shop:shop_postal_code'},
 'commerce.tax_identifiers':{eori:'shop:shop_eori_number',vat:'shop:shop_tax_id_vat',ioss:'shop:shop_tax_id_ioss',arn:'shop:shop_tax_id_arn',ein:'shop:shop_tax_id_ein'},
 'cart.appearance':{theme:'siteDesign:cart.theme'}
};
export class NativeActions extends CargoComposer {
 async normalizeTarget(op){if((columnContracts[op.action]&&!['columns.list','columns.create'].includes(op.action))||richTextContracts[op.action]||galleryContracts[op.action]||slideshowContracts[op.action]||widgetContracts[op.action]||videoContracts[op.action])return normalizeComponentTarget(this,op);if(!['images.size','images.replace'].includes(op.action))return {target:op.target};const normalized=op.target.slot!==undefined?await normalizeComponentTarget(this,op):{target:op.target,aliases:[]};if(op.action==='images.replace')return normalized;const observed=await inspectImageCode(this,{...op,target:normalized.target});return {target:{pageId:op.target.pageId,...(observed.componentId?{componentId:observed.componentId}:{}),slot:observed.slot},aliases:[...(normalized.aliases??[]),...(observed.assetOccurrences===1?[{pageId:op.target.pageId,assetId:observed.value.assetId}]:[])]};}
 async panel(tip,id){await this.go(id||this.homeId);await this.page.locator(`button${selector('tooltip',tip)}`).click();}
 async pageMenu(id){await this.go(id);await this.page.locator('button.pages-button').click();const row=this.page.locator(`.drag-item${selector('data-id',id)}`);await row.waitFor();return row;}
 async settings(id){const row=await this.pageMenu(id);await row.hover();await row.locator('button.more-button').click();await this.page.getByRole('button',{name:'Settings...',exact:true}).click();await this.page.locator('input[name="tags"]').waitFor();}
 async layout(op){await this.panel(op.target.scope==='default'?'Default Page Settings':'Local Page Settings',op.target.pageId);await this.page.locator('input[id^="scrubber/"]').first().waitFor();if(['layout.border','layout.shadow'].includes(op.action)){await this.page.getByText(op.target.scope==='default'?'More Options':op.action==='layout.border'?'Page Border':'Page Shadow',{exact:true}).click();}}
 field(op,key){const [prefix,suffix,type]=layoutFields[op.action][key];const id=suffix===null?prefix:prefix+(op.target.scope==='default'?'':`[id="${op.target.pageId}"]`)+(op.target.scope==='default'?suffix.trimStart():suffix);return {loc:this.page.locator(type==='radio'?`input[id^=${JSON.stringify(id)}]`:`input${selector('id',id)}`),type};}
 async commerce(op){await this.page.goto(`https://${this.site.slug}.cargo.site/edit/commerce/settings`,{waitUntil:'domcontentloaded'});await this.page.locator('[name="shop:unit_system"]').waitFor({state:'attached'});for(const name of ['Information','Shipping','Checkout Customizations']){const heading=this.page.getByText(name,{exact:true});if(await heading.count())await heading.click();}}
 async settingPanel(op){const d=settingDefinitions[op.action];await this.panel(d.panel,this.homeId);if(d.style)await this.page.locator('[name="current_text_style_menu_tag"]').selectOption(op.target.style);if(d.section)await this.page.getByText(d.section,{exact:true}).click();return d;}
 settingLocator(op,descriptor){const [attr,raw]=descriptor;return this.page.locator(selector(attr,raw.replace('{style}',op.target.style||'')));}
 async readSetting(op){const d=await this.settingPanel(op),value={};for(const key of Object.keys(op.value||op.expected||d.fields)){const field=d.fields[key],loc=this.settingLocator(op,field);await loc.waitFor({state:'attached'});value[key]=field[2]==='check'?await loc.isChecked():field[2]==='number'?Number(await loc.inputValue()):await loc.inputValue();if(typeof value[key]==='number'&&!Number.isFinite(value[key]))throw new Error(`Unsupported numeric value for ${op.action}/${key}`);}return value;}
 async read(op){
  if(slideshowContracts[op.action])return readSlideshow(this,op);
  if(fontActionContracts[op.action])return readFontAction(this,op);
  if(pageBehaviorContracts[op.action])return readPageBehavior(this,op);
  const id=op.target?.pageId;
  if(galleryContracts[op.action])return readGallery(this,op);
  if(videoContracts[op.action])return readVideo(this,op);
  if(widgetContracts[op.action])return readWidget(this,op);
  if(richTextContracts[op.action])return readRichTextAction(this,op);
  if(mediaActionContracts[op.action])return readMediaAction(this,op);
  if(columnContracts[op.action])return readColumns(this,op);
  if(op.action.startsWith('assets.')){const assets=await readNativeAssets(this,id);if(op.action==='assets.list')return assets;const asset=assets.find(a=>a.id===op.target.assetId);if(!asset)throw new Error('Native asset not found in page library');return asset.originalUrl;}
  if(treeContracts[op.action])return readTreeAction(this,op);
  if(settingDefinitions[op.action])return this.readSetting(op);
  if(op.action==='styles.list'){await this.panel('Text Styles',this.homeId);await this.page.locator('[name="current_text_style_menu_tag"]').waitFor({state:'attached'});return this.page.locator('[name="current_text_style_menu_tag"] option').evaluateAll(es=>es.filter(e=>e.value!=='add_new').map(e=>({id:e.value,name:e.textContent})));}
  if(op.action==='mobile.preview'){await this.go(id);const control=this.page.locator(selector('id',`radio/viewport/${op.target.viewport}`));if(!await control.isChecked())await this.page.locator(`label${selector('for',await control.getAttribute('id'))}`).click();if(!await control.isChecked())throw new Error('Native viewport did not switch');return {viewport:op.target.viewport,pageId:id};}
  if(op.action==='publishing.preview'){await this.go(id);await this.page.locator('button[tooltip^="Preview Draft"]').click();await this.page.getByRole('button',{name:/^Preview Draft(?:\s*⌘[\\＼])?$/}).click();const frame=this.page.frameLocator('#client-frame');await frame.locator(`.page[id="${id}"]:not([editing="true"])`).waitFor();return {pageId:id,preview:true,url:this.page.url()};}
  if(op.action==='sites.list'){await this.dashboard();return this.inventory();}
  if(op.action==='sites.copy_link')return `https://${this.site.slug}.cargo.site/`;
  if(op.action==='sites.open'){await this.go(this.homeId);return {editorUrl:this.page.url()};}
  if(op.action==='account.identity'){await this.dashboard();return {accountHash:await this.account()};}
  if(op.action==='pages.open'){await this.go(id);return {id,title:await this.page.locator('button.pages-button .page-title').innerText(),editorUrl:this.page.url()};}
  if(op.action==='pages.direct_link'){await this.go(id);return this.page.frameLocator('#client-frame').locator('body').evaluate(()=>location.href);}
  if(op.action==='pages.rename')return this.title(id);
  if(['pages.hide','pages.tags','pages.index_visibility','pages.settings'].includes(op.action)){
   await this.settings(id);const values={hidden:await this.page.locator('[name="hide_page"]').isChecked(),tags:(await this.page.locator('[name="tags"]').inputValue()).split(',').map(s=>s.trim()).filter(Boolean),indexVisible:!await this.page.locator('[name="hide_from_index"]').isChecked()};
   return op.action==='pages.settings'?values:op.action==='pages.hide'?values.hidden:op.action==='pages.tags'?values.tags:values.indexVisible;
  }
  if(layoutFields[op.action]){await this.layout(op);const values={};for(const key of Object.keys(op.value||op.expected||layoutFields[op.action])){const {loc,type}=this.field(op,key);if(type==='radio')values[key]=await loc.evaluateAll(es=>es.find(e=>e.checked)?.value??null);else if(type==='checkbox')values[key]=await loc.isChecked();else values[key]=Number(await loc.inputValue());}return values;}
  if(op.action==='layout.read'){await this.layout(op);return this.page.locator('input').evaluateAll(es=>es.filter(e=>/^(scrubber|checkbox|radio)\//.test(e.id)&&!e.id.includes('viewport')).map(e=>({id:e.id,type:e.type,value:e.type==='checkbox'||e.type==='radio'?e.checked:e.value})));}
  if(commerceFields[op.action]){await this.commerce(op);const values={};for(const key of Object.keys(op.value||op.expected||commerceFields[op.action]))values[key]=await this.page.locator(selector('name',commerceFields[op.action][key])).inputValue();return values;}
  if(['code.read','code.page_html','code.page_css','code.site_html','code.site_css'].includes(op.action)){
   const site=op.action.startsWith('code.site_')||op.target.scope==='site';
   if(site){await this.panel('Site Settings',this.homeId);await this.page.getByText('CSS / HTML',{exact:true}).click();}else await this.panel('Code View',id);
   const language=op.action.endsWith('_css')?'CSS':op.action.endsWith('_html')?'HTML':op.target.language.toUpperCase();
   await this.page.getByText(language,{exact:true}).click();await this.page.locator('.CodeMirror').waitFor();return this.page.locator('.CodeMirror').evaluate(el=>el.CodeMirror.getValue());
  }
  if(op.action==='publishing.status'){await this.go(this.homeId);return {private:this.site.private,draftState:await this.page.locator('button[tooltip="Publish Settings"]').getAttribute('publish-state')};}
  throw new Error(`No native reader for ${op.action}`);
 }
 async setInput(loc,value){const tag=await loc.evaluate(e=>e.tagName);if(tag==='SELECT'){await loc.selectOption(String(value),{force:true});}else{await loc.fill(String(value));await loc.press('Enter');await loc.press('Tab');}}
 async setCheck(loc,value){if(await loc.isChecked()!==value){const id=await loc.getAttribute('id');await this.page.locator(`label${selector('for',id)}`).click();}}
 async write(op,value){
  if(slideshowContracts[op.action])return writeSlideshow(this,op,value);
  if(fontActionContracts[op.action])return writeFontAction(this,op,value);
  if(pageBehaviorContracts[op.action])return writePageBehavior(this,op,value);
  if(treeContracts[op.action])return writeTreeAction(this,op,value);
  if(galleryContracts[op.action])return writeGallery(this,op,value);
  if(videoContracts[op.action])return writeVideo(this,op,value);
  if(widgetContracts[op.action])return writeWidget(this,op,value);
  if(richTextContracts[op.action])return writeRichTextAction(this,op,value);
  if(mediaActionContracts[op.action])return writeMediaAction(this,op,value);
  if(columnContracts[op.action])return writeColumns(this,op,value);
  const id=op.target?.pageId;this.actions++;
  if(settingDefinitions[op.action]){const d=await this.settingPanel(op);for(const[key,v]of Object.entries(value)){const field=d.fields[key],loc=this.settingLocator(op,field);if(field[2]==='check')await this.setCheck(loc,v);else await this.setInput(loc,v);}}
  else if(op.action==='pages.rename'){const row=await this.pageMenu(id);await row.locator('.title span').click();await row.locator('.title span').dblclick();const input=row.locator('input[data-no-dnd="true"]');await input.fill(value);await input.press('Enter');await this.page.keyboard.press('Escape');}
  else if(['pages.hide','pages.tags','pages.index_visibility'].includes(op.action)){await this.settings(id);if(op.action==='pages.tags')await this.setInput(this.page.locator('[name="tags"]'),value.join(', '));else await this.setCheck(this.page.locator(`[name="${op.action==='pages.hide'?'hide_page':'hide_from_index'}"]`),op.action==='pages.hide'?value:!value);}
  else if(layoutFields[op.action]){await this.layout(op);for(const [key,v]of Object.entries(value)){const {loc,type}=this.field(op,key);if(type==='checkbox')await this.setCheck(loc,v);else if(type==='radio'){const input=loc.locator(`xpath=self::*[@value=${JSON.stringify(v)}]`);if(!await input.isChecked())await this.page.locator(`label${selector('for',await input.getAttribute('id'))}`).click();}else await this.setInput(loc,v);}}
  else if(commerceFields[op.action]){await this.commerce(op);for(const[key,v]of Object.entries(value))await this.setInput(this.page.locator(selector('name',commerceFields[op.action][key])),v);}
  else if(['code.page_html','code.page_css','code.site_html','code.site_css'].includes(op.action)){
   await this.read(op);const editor=this.page.locator('.CodeMirror');
   // Clicking rendered HTML syntax can open Cargo's tag popover. Focus the
   // editor's ordinary input instead, then use its native keyboard transaction.
   const input=editor.locator('textarea');await input.focus();
   if(!await input.evaluate(el=>el===document.activeElement))throw new Error('Code View input did not receive focus');
   await this.page.keyboard.press(process.platform==='darwin'?'Meta+A':'Control+A');await this.page.keyboard.insertText(value);
   if(!op.action.endsWith('_css'))await this.page.getByRole('button',{name:'Update',exact:true}).click();
  }
  else throw new Error(`No native writer for ${op.action}`);
  const writer=this.page;const probe=await this.context.newPage();probe.setDefaultTimeout(15000);
  try{this.page=probe;for(let attempt=0;attempt<3;attempt++){const observed=await this.read(op);if(equal(actionComparable(op,observed),actionComparable(op,value)))return observed;}throw new Error(`Native ${op.action} did not persist after independent reload`);}finally{this.page=writer;await probe.close();}
 }
}
