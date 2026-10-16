import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {remoteBudget,delay} from '../src/remote.mjs';
import {CargoCollaborators} from '../src/handoff.mjs';

async function fixture(t){
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage();await page.route('**/*',route=>route.abort());
 const d=new CargoCollaborators({});d.page=page;
 await page.setContent(`<style>.user{margin:20px}label{display:block;padding:12px}#roles{position:fixed;left:500px;top:20px;background:white}button,[contenteditable]{padding:10px}[contenteditable]{display:inline-block;min-width:220px}</style>
 <div class="uiWindow" window-name="editors"><form id="invite"><div class="user editable"><span contenteditable="true"></span><button type="button" class="user-role-button">Editor</button></div><button type="submit" class="disabled">Invite</button></form>
 <div class="user"><div class="email-printed">source@example.invalid</div><button class="user-role-button disabled" type="button">Admin</button></div>
 <div class="user"><div class="email-printed">client@example.invalid</div><button class="user-role-button" type="button">Editor</button></div></div>
 <script>
 window.submissions=[];window.changes=[];
 const field=document.querySelector('[contenteditable]'),submit=document.querySelector('[type=submit]');
 field.addEventListener('keyup',()=>submit.classList.toggle('disabled',!field.textContent.includes('@')));
 document.addEventListener('mousedown',event=>{const button=event.target.closest('.user-role-button');if(!button||button.classList.contains('disabled'))return;
 document.querySelector('#roles')?.remove();const menu=document.createElement('div');menu.id='roles';menu.className='menu-ui';
 for(const role of ['Admin','Editor','Viewer']){const item=document.createElement('label');item.setAttribute('type','checkbox');item.innerHTML='<div class="checkbox-label">'+role+'</div><input type="checkbox" readonly>';const armedAt=performance.now()+150;item.onpointerup=()=>{if(performance.now()<armedAt)return;setTimeout(()=>{button.textContent=role;if(!button.closest('.editable'))window.changes.push(role);menu.remove();},20);};menu.append(item);}document.body.append(menu);});
 document.querySelector('#invite').onsubmit=event=>{event.preventDefault();window.submissions.push({email:field.textContent,role:document.querySelector('.editable button').textContent});};
 </script>`);
 return {d,page};
}
test('native press-menu invitation preparation is zero-write and uses exact email and role',async t=>{
 const {d,page}=await fixture(t);await d.prepareInvite('new@example.invalid','admin');assert.equal(d.actions,0);assert.deepEqual(await page.evaluate(()=>window.submissions),[]);assert.equal(await d.panel.locator('.editable button').innerText(),'Admin');
 let checkpoints=0;await d.invite(async()=>{checkpoints++;assert.equal(await page.evaluate(()=>window.submissions.length),0);});assert.equal(checkpoints,1);assert.equal(d.actions,1);assert.deepEqual(await page.evaluate(()=>window.submissions),[{email:'new@example.invalid',role:'Admin'}]);
});
test('native role mutation checkpoints before selecting and preserves other members',async t=>{
 const {d,page}=await fixture(t);await page.evaluate(()=>{const row=[...document.querySelectorAll('.user')].find(e=>e.textContent.includes('client@example.invalid'));row.title='client@example.invalid';row.querySelector('.email-printed').textContent='Client Person';});const before=await d.members();let checkpoints=0;await d.setRole('client@example.invalid','admin',async()=>{checkpoints++;assert.deepEqual(await page.evaluate(()=>window.changes),[]);});
 const after=await d.members();assert.equal(checkpoints,1);assert.equal(d.actions,1);assert.equal(after.find(m=>m.email==='client@example.invalid').role,'admin');assert.deepEqual(after.find(m=>m.email==='source@example.invalid'),before.find(m=>m.email==='source@example.invalid'));
});
test('locked roles and duplicate member identities refuse mutation',async t=>{
 const {d,page}=await fixture(t);await assert.rejects(d.setRole('source@example.invalid','viewer',async()=>{}),/locked/);assert.equal(d.actions,0);
 await page.evaluate(()=>{const row=document.querySelector('.user:not(.editable)');row.after(row.cloneNode(true));});await assert.rejects(d.members(),/duplicate/);
});
test('failed journal checkpoint cannot send an invitation',async t=>{
 const {d,page}=await fixture(t);await d.prepareInvite('new@example.invalid','admin');await assert.rejects(d.invite(async()=>{throw Error('Journal unavailable');}),/Journal/);assert.deepEqual(await page.evaluate(()=>window.submissions),[]);assert.equal(d.actions,0);
});

test('display-name rows use their email title; pending invitations remain unconfirmed',async t=>{
 const {d,page}=await fixture(t);await page.evaluate(()=>{const row=document.querySelector('.user:not(.editable)');row.title='source@example.invalid';row.querySelector('.email-printed').textContent='Source Person';const pending=document.createElement('div');pending.className='user pending disabled';pending.innerHTML='<div class="email-printed">pending@example.invalid</div><div class="invited">(invited)</div>';document.querySelector('[window-name=editors]').append(pending);});
 const rows=await d.members();assert.equal(rows.find(m=>m.email==='source@example.invalid').role,'admin');const pending=rows.find(m=>m.email==='pending@example.invalid');assert.equal(pending.state,'invited');assert.equal(pending.role,null);assert.equal(pending.locked,true);
});

test('autocomplete or post-preparation address changes cannot redirect an invitation',async t=>{
 const {d,page}=await fixture(t);await d.prepareInvite('new@example.invalid','admin');await page.evaluate(()=>{const hint=document.createElement('span');hint.className='visible-hint';hint.textContent='.different';document.querySelector('[window-name=editors]').append(hint);});let checkpoint=false;await assert.rejects(d.invite(async()=>{checkpoint=true;}),/autocomplete/);assert.equal(checkpoint,false);assert.equal(d.actions,0);
 await page.locator('.visible-hint').evaluate(e=>e.remove());await assert.rejects(d.invite(async()=>{await d.panel.locator('[contenteditable=true]').fill('other@example.invalid');}),/recipient/);assert.equal(d.actions,0);assert.deepEqual(await page.evaluate(()=>window.submissions),[]);
});

test('deadline during journal checkpoint prevents later invitation and role submission',async t=>{
 const {d,page}=await fixture(t);await d.prepareInvite('new@example.invalid','admin');d.budget=remoteBudget(50);
 await assert.rejects(d.invite(async()=>{await delay(100);}),e=>e.code==='REMOTE_PENDING');assert.deepEqual(await page.evaluate(()=>window.submissions),[]);
 d.budget=remoteBudget(3000);
 await assert.rejects(d.setRole('client@example.invalid','admin',async()=>{d.budget=remoteBudget(10);await delay(40);}),e=>e.code==='REMOTE_PENDING');
 await delay(50);assert.deepEqual(await page.evaluate(()=>window.changes),[]);
});
test('incomplete member hydration is observed until identities and roles are ready',async t=>{
 const {d,page}=await fixture(t);await page.evaluate(()=>{const row=document.querySelector('.user:not(.editable) .user-role-button');row.textContent='';setTimeout(()=>{row.textContent='Admin';},250);});
 const rows=await d.members();assert.equal(rows.find(m=>m.email==='source@example.invalid').role,'admin');
});
