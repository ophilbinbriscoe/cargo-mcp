import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {CargoDashboard} from '../src/native-sites.mjs';

async function setup(t){const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage(),driver=new CargoDashboard({});driver.page=page;return {page,driver};}
const card=(id,slug,title)=>`<div class="site" s-id="${id}" s-url="${slug}"><div class="title-wrapper"><span class="title">${title}</span></div><span class="site-private"></span></div>`;

test('native dashboard inventory waits for complete stable cards and requested creation identity',async t=>{
 const {page,driver}=await setup(t);await page.route('https://cargo.site/',r=>r.fulfill({contentType:'text/html',body:card('1','old','Existing')}));await page.goto('https://cargo.site/');
 await page.evaluate(()=>setTimeout(()=>{const e=document.createElement('div');e.className='site';e.setAttribute('s-id','2');e.innerHTML='<div class="title-wrapper"><span class="title"></span></div><span class="site-private"></span>';document.body.append(e);setTimeout(()=>{e.setAttribute('s-url','fresh');e.querySelector('.title').textContent='Fresh draft';},250);},100));
 const result=await driver.inventory({newSince:['1'],timeoutMs:4000});assert.equal(result.length,2);assert.equal(result[1].slug,'fresh');assert.equal(result[1].title,'Fresh draft');assert.equal(driver.actions,0);
});
test('duplicate dashboard identities time out as pending instead of being accepted or mutated',async t=>{
 const {page,driver}=await setup(t);await page.route('https://cargo.site/',r=>r.fulfill({contentType:'text/html',body:card('1','old','A')+card('1','other','B')}));await page.goto('https://cargo.site/');await assert.rejects(driver.inventory({timeoutMs:250}),e=>e.code==='REMOTE_PENDING');assert.equal(driver.actions,0);
});
test('account menu dismisses through its visible toggle when Escape does not close it',async t=>{
 const {page,driver}=await setup(t);await page.setContent('<button class="profile" onclick="document.querySelector(\'#identity\').hidden=!document.querySelector(\'#identity\').hidden">Profile</button><button id="identity" hidden>fixture@example.test</button>');const identity=await driver.account();assert.equal(identity.length,64);assert.equal(await page.locator('#identity').isVisible(),false);assert.equal(driver.actions,0);
});
test('native blank creation journals submission before click and waits for a hydrated result',async t=>{
 const {page,driver}=await setup(t);let submissions=0,captures=0;
 await page.route('https://cargo.site/templates',r=>r.fulfill({contentType:'text/html',body:'<div class="templates-nav"><button class="button-link">Blank</button></div><div class="template-site" s-id="3224257"><button class="duplicate" onclick="location.href=\'/\'">Duplicate</button></div>'}));
 await page.route('https://cargo.site/',r=>r.fulfill({contentType:'text/html',body:card('1','old','Existing')+'<div class="site" s-id="2" s-url=""><div class="title-wrapper"><span class="title"></span></div><span class="site-private"></span></div><script>setTimeout(()=>{const e=document.querySelector(\'[s-id="2"]\');e.setAttribute("s-url","fresh");e.querySelector(".title").textContent="Fresh";},250)</script>'}));
 const site=await driver.createBlank(['1'],async s=>{captures++;assert.equal(submissions,1);assert.equal(s.id,'2');},async()=>{submissions++;assert.equal(driver.actions,0);assert.equal(page.url(),'https://cargo.site/templates');});
 assert.equal(site.id,'2');assert.equal(driver.actions,1);assert.equal(captures,1);
});
