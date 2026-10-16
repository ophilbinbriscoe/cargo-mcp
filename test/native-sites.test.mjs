import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSite } from '../src/native-sites.mjs';
class FakeDashboard {
  constructor(shared){this.shared=shared;this.actions=0;}
  async open(){} async close(){} async dashboard(){}
  async account(){return this.shared.account;}
  async inventory(){return structuredClone(this.shared.sites);}
  async observation(){return [];}
  async editor(site){return `https://${site.slug}.cargo.site/edit/L123`;}
  async createBlank(ids,capture){this.actions++;const site={id:'123',slug:'native-proof',title:'Blank Template copy',private:true};this.shared.sites.push(site);if(this.shared.failBeforeCapture)throw new Error('Timeout after submit');await capture(site);if(this.shared.failAfterCapture)throw new Error('Interrupted after identity checkpoint');return site;}
}
async function setup(){const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-site-'));return {config:{mode:'cargo',profile:'test',profileDir:path.join(dir,'profile'),localRoot:dir},shared:{account:'account-one',sites:[]},close:()=>rm(dir,{recursive:true,force:true})};}
test('native creation checkpoints identity, reuses same key, and rejects changed account',async()=>{
 const s=await setup();try{let r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'ok');assert.equal(r.browserWrites,1);assert.equal(r.dashboardSites,1);assert.equal(r.site.editorUrl,'https://native-proof.cargo.site/edit/L123');
 r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.reused,true);assert.equal(r.browserWrites,0);assert.equal(s.shared.sites.length,1);assert.ok(JSON.stringify(r).length<1200);
 s.shared.account='other-account';r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');assert.match(r.message,/account differs/);assert.equal(s.shared.sites.length,1);
 }finally{await s.close();}
});
test('uncaptured post-submit identity never adopts an unrelated sole dashboard difference or retries',async()=>{
 const s=await setup();try{s.shared.failBeforeCapture=true;let r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');assert.equal(s.shared.sites.length,1);s.shared.failBeforeCapture=false;
 r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');assert.match(r.message,/no captured native identity/);assert.equal(r.browserWrites,0);assert.equal(s.shared.sites.length,1);
 }finally{await s.close();}
});
test('captured creation resumes verification without duplicate; missing site blocks replacement',async()=>{
 const s=await setup();try{s.shared.failAfterCapture=true;let r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');s.shared.failAfterCapture=false;
 r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'ok');assert.equal(r.browserWrites,0);s.shared.sites=[];
 r=await createSite(s.config,'proof',{driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');assert.equal(r.browserWrites,0);
 }finally{await s.close();}
});
test('reserved request keys are rejected before opening browser',async()=>{const s=await setup();try{for(const key of ['__proto__','prototype','constructor'])await assert.rejects(createSite(s.config,key),/Invalid requestKey/);}finally{await s.close();}});

test('dashboard reports an expired session after bounded hydration without bypassing identity or repeated reloads',async()=>{const {CargoDashboard}=await import('../src/native-sites.mjs');let navigations=0;const driver=new CargoDashboard({});driver.page={goto:async()=>{navigations++;},locator:()=>({waitFor:async()=>{throw new Error('Hydration timed out');}}),getByRole:(role,options)=>{assert.equal(role,'button');assert.equal(options.name,'Login ↗');return {isVisible:async()=>true};}};await assert.rejects(()=>driver.dashboard(),/authentication expired/);assert.equal(navigations,1);assert.equal(driver.actions,0);});

test('private site duplication retains source identity and never repeats uncertain copies',async()=>{for(const flag of [null,'failBeforeCapture','failAfterCapture']){const s=await setup();class Copier extends FakeDashboard{async duplicatePrivate(source,ids,capture,submitting){assert.equal(source.id,'99');await submitting();return this.createBlank(ids,capture);}}const run=()=>createSite(s.config,'copy',{sourceSiteId:'99',driver:new Copier(s.shared)});try{s.shared.sites.push({id:'99',slug:'original',title:'Private source',private:true});if(flag)s.shared[flag]=true;let r=await run();assert.equal(r.browserWrites,1);assert.equal(s.shared.sites.length,2);if(flag)s.shared[flag]=false;r=await run();assert.equal(r.browserWrites,0);assert.equal(r.status,flag==='failBeforeCapture'?'blocked':'ok');assert.equal(s.shared.sites.length,2);r=await createSite(s.config,'copy',{driver:new Copier(s.shared)});assert.equal(r.status,'blocked');assert.match(r.message,/different creation source/);assert.equal(r.browserWrites,0);}finally{await s.close();}}});
test('site duplication refuses public or absent sources before creating a checkpoint or site',async()=>{const s=await setup();try{s.shared.sites=[{id:'99',slug:'original',title:'Public source',private:false}];const r=await createSite(s.config,'copy',{sourceSiteId:'99',driver:new FakeDashboard(s.shared)});assert.equal(r.status,'blocked');assert.match(r.message,/private source/);assert.equal(r.browserWrites,0);await assert.rejects(createSite(s.config,'copy',{sourceSiteId:'invalid'}),/observed native site ID/);}finally{await s.close();}});

test('private copy preparation failure remains retryable until the submission boundary',async()=>{const s=await setup();let failPreparation=true;class Copier extends FakeDashboard{async duplicatePrivate(source,ids,capture,submitting){if(failPreparation)throw new Error('Menu not ready');await submitting();return this.createBlank(ids,capture);}}const run=()=>createSite(s.config,'copy',{sourceSiteId:'99',driver:new Copier(s.shared)});try{s.shared.sites.push({id:'99',slug:'original',title:'Source',private:true});let r=await run();assert.equal(r.browserWrites,0);assert.equal(s.shared.sites.length,1);failPreparation=false;r=await run();assert.equal(r.status,'ok');assert.equal(r.browserWrites,1);assert.equal(s.shared.sites.length,2);assert.equal((await run()).browserWrites,0);}finally{await s.close();}});
