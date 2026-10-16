import test from 'node:test';import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {readPinLayout,writePinLayout} from '../src/native-page-behavior.mjs';
test('pin layout handles required adjustment, enable-before-disable, repeat and invalid empty behavior',async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
 await page.setContent(`<div id="panel"><button class="button-adjust"></button><button class="button-fixed"></button><button class="button-overlay"></button></div><script>
 const state={adjust:false,fixed:false,overlay:true};function draw(){for(const key of Object.keys(state))document.querySelector('.button-'+key).setAttribute('button-state',key==='adjust'&&!state.fixed&&!state.overlay?'required':state[key]?'selected':'available');}for(const key of Object.keys(state))document.querySelector('.button-'+key).onclick=()=>{if(key==='adjust'&&!state.fixed&&!state.overlay)throw Error('Required control clicked');state[key]=!state[key];if(!state.fixed&&!state.overlay)state.adjust=true;draw();};draw();</script>`);
 const d={actions:0},p=page.locator('#panel'),value={adjustContents:true,fixed:false,overlayContents:false};
 await writePinLayout(d,p,value);assert.deepEqual(await readPinLayout(p),value);assert.equal(d.actions,2);
 await writePinLayout(d,p,value);assert.equal(d.actions,2);
 await writePinLayout(d,p,{adjustContents:false,overlayContents:true});assert.deepEqual(await readPinLayout(p),{adjustContents:false,fixed:false,overlayContents:true});assert.equal(d.actions,4);
 await assert.rejects(writePinLayout(d,p,{overlayContents:false}),/requires/);assert.equal(d.actions,4);
});
