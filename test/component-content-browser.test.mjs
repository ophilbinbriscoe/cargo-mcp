import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {galleryContracts,readGallery,writeGallery} from '../src/native-galleries.mjs';
import {slideshowContracts,readSlideshow,writeSlideshow} from '../src/native-slideshow.mjs';
import {widgetContracts,readWidget,writeWidget} from '../src/native-widgets.mjs';
import {NativeActions} from '../src/native-actions.mjs';

const prefix='<h1>Unmanaged introduction</h1><column-set id="other"><column-unit slot="0"><p>Neighbor text</p></column-unit><column-unit slot="1"><media-item hash="Z9"><figcaption>Neighbor caption</figcaption></media-item></column-unit></column-set>';
const wrap=inner=>prefix+'<column-set id="selected" gutter="2"><column-unit slot="0">Left untouched</column-unit><column-unit slot="1">Middle untouched</column-unit><column-unit slot="2">'+inner+'</column-unit></column-set><p>Trailing text</p>';
async function fixture(t,source){
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
 return {page,source,writes:0,read:async function(){return this.source;},write:async function(_,value){this.writes++;this.source=value;return value;}};
}
const target={pageId:'P1',componentId:'selected',slot:'2'};

test('identified gallery and slideshow actions preserve other components and unowned settings',async t=>{
 const d=await fixture(t,wrap('<gallery-slideshow transition-speed="2" data-custom="retained"><media-item hash="A1"><figcaption>First caption</figcaption></media-item><media-item hash="B2"><figcaption>Second caption</figcaption></media-item></gallery-slideshow>'));
 const reorder={action:'galleries.reorder',target};galleryContracts[reorder.action].target.parse(target);
 assert.deepEqual(await readGallery(d,reorder),{assetIds:['A1','B2']});
 await writeGallery(d,reorder,{assetIds:['B2','A1']});assert.deepEqual(await readGallery(d,reorder),{assetIds:['B2','A1']});
 const settings={action:'galleries.slideshow',target,value:{delay:8,autoplay:false}};slideshowContracts[settings.action].target.parse(target);
 assert.deepEqual(await readSlideshow(d,settings),{delay:3,autoplay:true});await writeSlideshow(d,settings,settings.value);
 assert.deepEqual(await readSlideshow(d,settings),settings.value);assert.ok(d.source.startsWith(prefix));assert.ok(d.source.endsWith('<p>Trailing text</p>'));
 assert.match(d.source,/transition-speed="2"/);assert.match(d.source,/data-custom="retained"/);assert.match(d.source,/<figcaption>First caption<\/figcaption>/);
 const before=d.source;await assert.rejects(writeGallery(d,{...reorder,target:{pageId:'P1',slot:'0'}},{assetIds:['A1','B2']}),/direct two-column/);assert.equal(d.source,before);
});

test('identified widget creation and edits preserve every other component and Column',async t=>{
 const d=await fixture(t,wrap('<br>')),create={action:'marquee.create',target},value={text:'Original generic words',direction:'horizontal',height:'3rem',interactive:false};
 widgetContracts[create.action].target.parse(target);assert.equal(await readWidget(d,create),null);await writeWidget(d,create,value);
 const content={action:'marquee.content',target};await writeWidget(d,content,{text:'Revised generic words'});assert.deepEqual(await readWidget(d,content),{text:'Revised generic words'});
 assert.ok(d.source.startsWith(prefix));assert.match(d.source,/<column-unit slot="0">Left untouched<\/column-unit>/);assert.match(d.source,/<column-unit slot="1">Middle untouched<\/column-unit>/);
 const writes=d.writes;await assert.rejects(writeWidget(d,{...content,target:{...target,componentId:'missing'}},{text:'No write'}),/missing/);assert.equal(d.writes,writes);
 d.source=d.source.replace('id="other"','id="selected"');await assert.rejects(readWidget(d,content),/duplicated/);
});

test('identified component actions reject post-save changes outside their target',async t=>{
 for(const kind of ['gallery','slideshow','widget']){
  const inner=kind==='widget'?'<marquee-set direction="horizontal" height="3rem" pointer-interaction="false"><marquee-inner slot="contents">Original</marquee-inner></marquee-set>':'<gallery-slideshow><media-item hash="A1"></media-item><media-item hash="B2"></media-item></gallery-slideshow>';
  const d=await fixture(t,wrap(inner));d.write=async function(_,source){this.source=source.replace('Neighbor text','Unexpected neighbor change');return this.source;};
  const call=kind==='widget'?()=>writeWidget(d,{action:'marquee.content',target},{text:'Revised'}):kind==='gallery'?()=>writeGallery(d,{action:'galleries.reorder',target},{assetIds:['B2','A1']}):()=>writeSlideshow(d,{action:'galleries.slideshow',target},{delay:7});
  await assert.rejects(call,error=>error.code==='NATIVE_PRESERVATION_FAILED');
 }
});

test('Code View keyboard writes focus its input without opening syntax-tag popovers',async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const context=await browser.newContext(),page=await context.newPage();
 await page.setContent('<div class="CodeMirror"><textarea>Original</textarea><span>Clickable rendered HTML tag</span></div><button>Update</button>');
 await page.evaluate(()=>{
  window.saved='Original';window.tagPopoverOpened=false;
  document.querySelector('.CodeMirror').addEventListener('click',()=>{window.tagPopoverOpened=true;const layer=document.createElement('div');layer.id='clickout-layer-html-tag-window';layer.style='position:fixed;inset:0;z-index:1000';document.body.append(layer);});
  document.querySelector('button').addEventListener('click',()=>{window.saved=document.querySelector('textarea').value;});
 });
 const driver=new NativeActions({});driver.page=page;driver.context=context;driver.read=async()=>page.evaluate(()=>window.saved);
 assert.equal(await driver.write({action:'code.page_html',target:{pageId:'P1'}},'<p>Typed source</p>'),'<p>Typed source</p>');
 assert.equal(await page.evaluate(()=>window.tagPopoverOpened),false);assert.equal(driver.actions,1);
});

test('Code View readback accepts attribute reordering but refuses changed text',async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const context=await browser.newContext(),page=await context.newPage();
 await page.setContent('<div class="CodeMirror"><textarea></textarea></div><button>Update</button>');
 await page.evaluate(()=>{window.saved='';window.tamper=false;document.querySelector('button').onclick=()=>{const template=document.createElement('template');template.innerHTML=document.querySelector('textarea').value;for(const el of template.content.querySelectorAll('*')){const attrs=[...el.attributes].map(a=>[a.name,a.value]).sort();for(const a of [...el.attributes])el.removeAttribute(a.name);for(const [name,value]of attrs)el.setAttribute(name,value);}if(window.tamper)template.content.querySelector('p').textContent='Foreign edit';window.saved=template.innerHTML;};});
 const driver=new NativeActions({});driver.page=page;driver.context=context;driver.read=async()=>page.evaluate(()=>window.saved);
 const op={action:'code.page_html',target:{pageId:'P1'}},source='<p id="intro" class="body">Approved copy</p>';
 assert.equal(await driver.write(op,source),'<p class="body" id="intro">Approved copy</p>');assert.equal(driver.actions,1);
 await page.evaluate(()=>window.tamper=true);await assert.rejects(()=>driver.write(op,source),/did not persist/);
});

test('marquee speed settings preserve rich content, links, media and unowned attributes',async t=>{
 const inner='<marquee-set direction="horizontal" height="4rem" pointer-interaction="false" data-custom="retained"><marquee-inner slot="contents"><h2><a href="/page">Linked words</a></h2><media-item hash="A1"></media-item></marquee-inner></marquee-set>',d=await fixture(t,wrap(inner)),op={action:'marquee.settings',target,value:{speed:-2}};
 assert.deepEqual(await readWidget(d,op),{speed:-10});await writeWidget(d,op,op.value);assert.deepEqual(await readWidget(d,op),{speed:-2});
 assert.equal(d.source.replace(' speed="-2"',''),wrap(inner));
 await writeWidget(d,op,{speed:0});assert.deepEqual(await readWidget(d,op),{speed:0});
 await writeWidget(d,op,{speed:-10});assert.equal(d.source,wrap(inner));
 d.write=async function(_,source){this.source=source.replace('Linked words','Changed words');return this.source;};
 await assert.rejects(writeWidget(d,op,{speed:3}),error=>error.code==='NATIVE_PRESERVATION_FAILED');
});

test('marquee content edits retain signed speed and settings reject invalid or ambiguous values',async t=>{
 const d=await fixture(t,wrap('<marquee-set direction="horizontal" height="4rem" pointer-interaction="false" speed="-2"><marquee-inner slot="contents">Original</marquee-inner></marquee-set>'));
 await writeWidget(d,{action:'marquee.content',target},{text:'Changed'});assert.match(d.source,/speed="-2"/);assert.deepEqual(await readWidget(d,{action:'marquee.content',target}),{text:'Changed'});
 const schema=widgetContracts['marquee.settings'].value;
 for(const value of [{},{speed:101},{speed:NaN},{speed:Infinity},{script:'no'},{height:'bad" onclick="bad'}])assert.equal(schema.safeParse(value).success,false);
 d.source=d.source.replace('speed="-2"','speed="NaN"');await assert.rejects(readWidget(d,{action:'marquee.settings',target,value:{speed:1}}),/numeric/);
});
