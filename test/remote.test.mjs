import test from 'node:test';
import assert from 'node:assert/strict';
import {observeStable,observeReadiness,remotePending,operationFailure,creationFailure,boundedObservation,remoteBudget,delay} from '../src/remote.mjs';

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

test('hung observations hit a hard cutoff and receive cancellation',async()=>{
 let signal;const started=performance.now();
 await assert.rejects(boundedObservation(args=>{signal=args.signal;return new Promise(()=>{});},{timeoutMs:40}),e=>e.code==='REMOTE_PENDING');
 assert.equal(signal.aborted,true);assert.ok(performance.now()-started<1500);
});
test('transient read failures back off; invalid identities fail immediately',async()=>{
 let now=0,reads=0;const pauses=[];
 assert.equal(await observeStable(async()=>{if(++reads<3)throw Object.assign(Error('Slow network'),{name:'TimeoutError'});return 'ready';},{timeoutMs:3000,now:()=>now,sleep:async ms=>{pauses.push(ms);now+=ms;}}),'ready');
 assert.deepEqual(pauses,[100,200,400]);let invalid=0;
 await assert.rejects(observeStable(async()=>{invalid++;throw Error('Wrong identity');}),/Wrong identity/);assert.equal(invalid,1);
});
test('a stable value arriving past the deadline is not accepted',async()=>{
 let now=0;await assert.rejects(observeStable(async()=>{now+=60;return 'ready';},{timeoutMs:100,initialDelayMs:1,now:()=>now,sleep:async ms=>{now+=ms;}}),e=>e.code==='REMOTE_PENDING');
});
test('operation budget is shared across steps and prevents starting work after cutoff',async()=>{
 const budget=remoteBudget(60);await budget.run(()=>delay(25));let started=false;
 await assert.rejects(budget.run(()=>new Promise(()=>{})),e=>e.code==='REMOTE_PENDING');
 assert.throws(()=>budget.check(),e=>e.code==='REMOTE_PENDING');
 await assert.rejects(budget.run(()=>{started=true;}),e=>e.code==='REMOTE_PENDING');assert.equal(started,false);
});
