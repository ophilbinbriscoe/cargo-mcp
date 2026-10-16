import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {homepageAssignments} from '../src/native-page-behavior.mjs';

test('homepage inventory reads nested Set role indicators and direct page indicators independently',async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
 const driver={page,homeId:'P1',go:async()=>{
  await page.setContent('<button class="pages-button">Pages</button><div class="page-list"><div style="height:300px;overflow:auto"><div style="height:180px">'+
   '<div class="drag-item" data-id="S1" data-parent="root" style="top:0px"><div class="set" open><div class="summary-row"><div class="set-drag-handle-inner"><div class="title"><span>Set home</span></div></div><div class="page-role-buttons"><button class="home">Home</button></div></div></div></div>'+
   '<div class="drag-item" data-id="P1" data-parent="root" style="top:40px"><div class="page"><div class="summary-title"><div class="title"><span>Page home</span></div></div></div><button class="home">Home</button></div>'+
   '<div class="drag-item" data-id="S2" data-parent="root" style="top:80px"><div class="set" open><div class="summary-row"><div class="set-drag-handle-inner"><div class="title"><span>Unassigned</span></div></div></div><div class="unrelated-child"><button class="home">Child marker</button></div></div></div>'+
   '</div></div></div><div id="menu"></div>');
  await page.evaluate(()=>{
   document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('#menu').replaceChildren();});
   for(const handle of document.querySelectorAll('.summary-title,.set-drag-handle-inner'))handle.addEventListener('contextmenu',e=>{
    e.preventDefault();const id=handle.closest('.drag-item').dataset.id;if(id==='S2')throw new Error('Unrelated child marker must not identify Set ownership');
    document.querySelector('#menu').innerHTML='<div>Set as Homepage</div>'+['Desktop & Mobile','Desktop','Mobile'].map(choice=>'<label><div>'+choice+'</div><input type="checkbox" '+((id==='S1'&&choice==='Desktop'||id==='P1'&&choice==='Mobile')?'checked':'')+'></label>').join('');
   });
  });
 }};
 assert.deepEqual(await homepageAssignments(driver),{desktop:'S1',mobile:'P1'});
});
