import test from 'node:test';
import assert from 'node:assert/strict';
import {observeStable,observeReadiness,remotePending,operationFailure,creationFailure} from '../src/remote.mjs';

test('readiness waits through incomplete and changing observations with bounded backoff',async()=>{
 let now=0,index=0;const pauses=[],samples=[null,{id:'P1',title:''},{id:'P1',title:'Draft'},{id:'P1',title:'Ready'},{id:'P1',title:'Ready'}];
 const value=await observeStable(async()=>samples[Math.min(index++,samples.length-1)],{accept:v=>!!v?.title,now:()=>now,sleep:async ms=>{pauses.push(ms);now+=ms;},timeoutMs:5000});
 assert.deepEqual(value,{id:'P1',title:'Ready'});assert.deepEqual(pauses,[100,200,400,800]);
});
test('unfinished reads become pending; invalid inputs and mutation errors never become automatic retries',async()=>{
 let now=0;await assert.rejects(observeStable(async()=>null,{accept:()=>false,now:()=>now,sleep:async ms=>{now+=ms;},timeoutMs:300}),e=>e.code==='REMOTE_PENDING');
 const timeout=Object.assign(new Error('Loading'),{name:'TimeoutError'});
 await assert.rejects(observeReadiness(async()=>{throw timeout;},'Waiting for editor'),e=>e.code==='REMOTE_PENDING');
 assert.equal(operationFailure(timeout).status,'blocked');
 await assert.rejects(observeReadiness(async()=>{throw new Error('Wrong identity');}),/Wrong identity/);
});
test('submission ambiguity outranks observational retryability and legacy phases stay conservative',()=>{
 const e=remotePending('Slow read');
 assert.deepEqual(creationFailure(e,{status:'preparing'}),{status:'pending',retryable:true,phase:'preparing',message:'Slow read'});
 assert.equal(creationFailure(e,{status:'captured',id:'P1'}).phase,'awaiting_confirmation');
 for(const status of ['submitted','pending','creating'])assert.equal(creationFailure(e,{status}).retryable,false);
});
