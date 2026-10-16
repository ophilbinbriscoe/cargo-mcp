import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {changeCollaborator,inspectHandoff,planHandoff,normalizeMembers,registerHandoff} from '../src/handoff.mjs';
import {hash} from '../src/model.mjs';
import {remotePending} from '../src/remote.mjs';
const account=hash('source@example.invalid');
const input={nativeSiteId:'123',recipientEmail:'client@example.invalid',role:'admin',requestKey:'handoff',expectedAccountHash:account};
async function setup(t){
 const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-access-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const config={mode:'cargo',profile:'proof',profileDir:path.join(dir,'profile'),localRoot:dir,timeoutMs:1000};
 const state={members:[{email:'source@example.invalid',role:'admin',locked:true}],sent:0,roles:0,account,exists:true};
 class Driver {
  actions=0;
  async open(){} async close(){} async dashboard(){} async account(){return state.account;}
  async inventory(){return state.exists?[{id:'123',title:'Fixture',slug:'fixture',private:true}]:[];}
  async users(){return this.members();} async members(){return structuredClone(state.members);}
  async prepareInvite(){if(state.prepareFailure)throw remotePending('Not ready');if(state.concurrent)state.members.push({email:'other@example.invalid',role:'viewer',locked:false});}
  async invite(submit){await submit();this.actions++;state.sent++;if(state.uncertainBefore)throw Error('Connection lost');state.members.push({email:input.recipientEmail,role:'admin',locked:false});if(state.unrelatedChange)state.members[0].role='viewer';if(state.uncertainAfter)throw Error('Lost acknowledgment');}
  async setRole(email,role,submit){await submit();this.actions++;state.roles++;state.members.find(m=>m.email===email).role=role;}
 }
 return {config,state,Driver,run:(args=input,options={})=>changeCollaborator(config,args,{driver:new Driver(),...options})};
}
test('handoff plan distinguishes absent, listed, and locked members without claiming ownership',()=>{
 assert.equal(planHandoff([],'client@example.invalid').next.tool,'cargo_invite_collaborator');
 const member={email:input.recipientEmail,role:'editor',locked:false};
 assert.equal(planHandoff([member],input.recipientEmail).next.tool,'cargo_set_collaborator_role');
 assert.equal(planHandoff([{...member,locked:true}],input.recipientEmail).next.action,'manual_review');
 const p=planHandoff([{...member,role:'admin'}],input.recipientEmail);
 assert.equal(planHandoff([{...member,role:null,state:'invited'}],input.recipientEmail).next.action,'await_recipient_acceptance');
 assert.equal(p.next.action,'confirm_recipient_access');assert.equal(p.subscriptionTransfer,false);assert.equal(p.primaryOwnershipTransfer,'not_established');
});
test('read-only inspection returns a bound site and account with no invitations',async t=>{
 const s=await setup(t);const r=await inspectHandoff(s.config,{nativeSiteId:'123',recipientEmail:input.recipientEmail},{driver:new s.Driver()});assert.equal(r.status,'ok');assert.equal(r.accountHash,account);assert.equal(r.next.role,'admin');assert.equal(r.browserWrites,0);assert.equal(s.state.sent,0);
});
test('invitation is once-only, independently observed, and journal stores hashed addresses',async t=>{
 const s=await setup(t);assert.equal((await s.run()).browserWrites,1);assert.equal((await s.run()).browserWrites,0);assert.equal(s.state.sent,1);
 const journal=await readFile(path.join(s.config.localRoot,'access/proof.json'),'utf8');assert.ok(!journal.includes('@'));assert.ok(journal.includes('confirmed'));
 s.state.members=s.state.members.filter(m=>m.email!==input.recipientEmail);assert.equal((await s.run()).status,'blocked');assert.equal(s.state.sent,1);
});
test('uncertain submissions only observe on retry, including different request keys',async t=>{
 const s=await setup(t);s.state.uncertainBefore=true;let r=await s.run();assert.equal(r.status,'pending');assert.equal(r.browserWrites,1);
 s.state.uncertainBefore=false;r=await s.run();assert.equal(r.browserWrites,0);assert.equal(s.state.sent,1);
 assert.equal((await s.run({...input,requestKey:'another'})).status,'blocked');assert.equal(s.state.sent,1);
 s.state.members.push({email:input.recipientEmail,role:'admin',locked:false});r=await s.run();assert.equal(r.status,'ok');assert.equal(r.browserWrites,0);assert.equal(s.state.sent,1);
});
test('lost acknowledgment recovers from fresh remote role without a duplicate message',async t=>{
 const s=await setup(t);s.state.uncertainAfter=true;assert.equal((await s.run()).status,'pending');s.state.uncertainAfter=false;assert.equal((await s.run()).status,'ok');assert.equal(s.state.sent,1);
});
test('account/site/key/precondition mismatches block without sending',async t=>{
 const s=await setup(t);s.state.account=hash('other');assert.equal((await s.run()).status,'blocked');s.state.account=account;s.state.exists=false;assert.equal((await s.run()).status,'blocked');s.state.exists=true;
 await s.run();assert.equal((await s.run({...input,role:'viewer'})).status,'blocked');assert.equal(s.state.sent,1);
 s.state.account=hash('other');assert.equal((await s.run({...input,expectedAccountHash:s.state.account,requestKey:'new'})).status,'blocked');
});
test('existing membership never resends; role changes require old-role match and unlocked control',async t=>{
 const s=await setup(t);s.state.members.push({email:input.recipientEmail,role:'editor',locked:false});assert.equal((await s.run()).status,'blocked');
 const args={...input,expectedRole:'viewer'};assert.equal((await s.run(args,{operation:'role'})).status,'blocked');
 args.expectedRole='editor';assert.equal((await s.run(args,{operation:'role'})).browserWrites,1);assert.equal((await s.run(args,{operation:'role'})).browserWrites,0);assert.equal(s.state.roles,1);assert.equal(s.state.sent,0);
 const locked={...input,requestKey:'locked',recipientEmail:'source@example.invalid',expectedRole:'admin',role:'viewer'};assert.equal((await s.run(locked,{operation:'role'})).status,'blocked');
});
test('preparation delay is retryable but concurrent membership changes block before sending',async t=>{
 const s=await setup(t);s.state.prepareFailure=true;assert.equal((await s.run()).status,'pending');s.state.prepareFailure=false;s.state.concurrent=true;assert.equal((await s.run()).status,'blocked');assert.equal(s.state.sent,0);
});
test('unrelated member changes after submission latch review',async t=>{
 const s=await setup(t);s.state.unrelatedChange=true;assert.equal((await s.run()).status,'blocked');s.state.members[0].role='admin';assert.equal((await s.run()).status,'blocked');assert.equal(s.state.sent,1);
});
test('input and observation validation refuse ambiguous or unbounded access identities',async t=>{
 const s=await setup(t);for(const patch of [{requestKey:'__proto__'},{recipientEmail:'bad'},{role:'owner'},{nativeSiteId:'../x'},{extra:true}])await assert.rejects(s.run({...input,...patch}));
 assert.throws(()=>normalizeMembers([]));assert.throws(()=>normalizeMembers([{email:input.recipientEmail,role:'owner'}]));assert.throws(()=>normalizeMembers(Array(2).fill({email:input.recipientEmail,role:'admin'})));
 assert.equal(s.state.sent,0);
});
test('access mutations are separate explicit tools with honest annotations',()=>{
 const tools=new Map();registerHandoff({registerTool:(name,meta,fn)=>tools.set(name,{meta,fn})},()=>{});
 assert.equal(tools.size,4);for(const name of ['cargo_invite_collaborator','cargo_set_collaborator_role']){assert.equal(tools.get(name).meta.annotations.readOnlyHint,false);assert.equal(tools.get(name).meta.annotations.destructiveHint,true);}
 assert.equal(tools.get('cargo_handoff_plan').meta.annotations.readOnlyHint,true);
});

test('recovery latches conflicting recipient or unrelated member changes without resubmitting',async t=>{
 for(const target of ['recipient','other']){const s=await setup(t);s.state.uncertainAfter=true;assert.equal((await s.run()).status,'pending');s.state.uncertainAfter=false;const row=s.state.members.find(m=>m.email===(target==='recipient'?input.recipientEmail:'source@example.invalid'));row.role='viewer';assert.equal((await s.run()).status,'blocked');row.role='admin';assert.equal((await s.run()).status,'blocked');assert.equal(s.state.sent,1);}
});

test('no-op requests bind intent and cannot later recreate removed access',async t=>{
 const s=await setup(t);s.state.members.push({email:input.recipientEmail,role:'admin',locked:false});
 assert.equal((await s.run()).outcome,'already_listed_with_role');
 assert.equal((await s.run({...input,role:'viewer'})).status,'blocked');
 s.state.members.pop();assert.equal((await s.run()).status,'blocked');assert.equal(s.state.sent,0);
});
test('hung preparation reaches cutoff; late completion never starts submission',async t=>{
 const s=await setup(t);s.config.operationTimeoutMs=100;let finish,entered=false;
 const driver=new s.Driver();driver.prepareInvite=()=>{entered=true;return new Promise(resolve=>{finish=resolve;});};
 const result=await changeCollaborator(s.config,input,{driver});assert.equal(entered,true);assert.equal(result.status,'pending');assert.equal(result.phase,'awaiting_remote');
 finish();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(s.state.sent,0);
});
