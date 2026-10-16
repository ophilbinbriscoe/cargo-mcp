import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {writeTreeAction} from '../src/native-tree.mjs';

test('native sibling drop collapses expanded Set and preserves its children',async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const context=await browser.newContext(),registered=new WeakSet();let parent='root',writes=0;
 const d={context,page:await context.newPage(),homeId:'P0',actions:0,async go(){
  const page=this.page;if(!registered.has(page)){registered.add(page);await page.exposeFunction('commitMove',p=>{parent=p;writes++;});}
  await page.setContent('<button class="pages-button">Pages</button><div class="page-list"><div style="height:400px;width:340px;overflow:auto;position:relative"><div id="rows" style="position:relative;height:300px"></div></div></div>');
  await page.evaluate(parent=>{
   let collapsed=false,dragging=false;const rows=document.querySelector('#rows');
   const data=()=>{const base=[['S1','root','set'],['S2','S1','set'],...(!collapsed?[['P1','S2','page']]:[])];if(parent==='root')base.unshift(['P0','root','page']);else base.push(['P0',parent,'page']);return base;};
   function render(){rows.innerHTML=data().map(([id,p,kind],i)=>`<div class="drag-item" data-id="${id}" data-parent="${p}" style="position:absolute;top:${i*41}px;width:100%;height:41px"><div class="${kind}" ${kind==='set'&&!(id==='S2'&&collapsed)?'open':''}><div class="${kind==='set'?'set-drag-handle-inner':'summary-title'}" style="height:40px">${kind==='set'?'<button class="summary-arrow">Toggle</button>':''}<span class="title"><span>${id}</span></span></div></div></div>`).join('');for(const button of rows.querySelectorAll('.summary-arrow'))button.onclick=()=>{if(button.closest('.drag-item').dataset.id==='S2'){collapsed=!collapsed;render();}};}
   render();document.addEventListener('mousedown',e=>{dragging=e.target.closest('[data-id="P0"]')!==null;});
   document.addEventListener('mousemove',()=>{if(dragging)rows.querySelector('[data-id="S2"]').classList.add('indicator-below');});
   document.addEventListener('mouseup',async()=>{if(dragging){dragging=false;parent=collapsed?'S1':'S2';await window.commitMove(parent);render();}});
  },parent);
 }};
 const value={parentId:'S1',beforeId:null};
 assert.deepEqual(await writeTreeAction(d,{action:'pages.move',target:{pageId:'P0'}},value),value);
 assert.equal(parent,'S1');assert.equal(writes,1);assert.equal(d.actions,1);
 assert.deepEqual(await writeTreeAction(d,{action:'pages.move',target:{pageId:'P0'}},value),value);assert.equal(writes,1);
});
