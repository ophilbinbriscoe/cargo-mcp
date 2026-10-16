import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { decide, confined, loadManifest, hash } from '../src/model.mjs';
import { loadConfig } from '../src/config.mjs';
import { lock, atomic, jsonRead } from '../src/storage.mjs';
test('three-way decisions retain remote changes and reject conflicting updates',()=>{
 const base={local:'A',remote:'A'};
 assert.equal(decide('A','A',base),'equal');assert.equal(decide('B','A',base),'write');
 assert.equal(decide('A','B',base),'preserve');assert.equal(decide('C','B',base),'conflict');
 assert.equal(decide('B','B',base),'equal');assert.equal(decide('A',undefined,base),'preserve');
 assert.equal(decide('B',undefined,base),'conflict');assert.equal(decide('A','B',undefined),'conflict');
 assert.equal(decide('A',undefined,undefined),'write');
});
test('workspace paths reject traversal and escaping symlinks; duplicate IDs fail',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-model-'));const root=path.join(dir,'root');
 const {mkdir}=await import('node:fs/promises');await mkdir(root);await writeFile(path.join(dir,'outside'),'secret');await symlink(path.join(dir,'outside'),path.join(root,'escape'));
 try{await assert.rejects(confined(root,'../outside'));await assert.rejects(confined(root,'escape'));
 await writeFile(path.join(root,'bad.json'),JSON.stringify({version:1,siteId:'demo',pages:[{id:'a',fields:[]},{id:'a',fields:[]}]}));await assert.rejects(loadManifest(root,'bad.json'),/Duplicate/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('profile lock excludes concurrent operations; atomic state is readable',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-lock-'));
 try{const release=await lock(dir);await assert.rejects(lock(dir),/locked/);await atomic(path.join(dir,'state.json'),{a:1});assert.deepEqual(await jsonRead(path.join(dir,'state.json')), {a:1});await release();await(await lock(dir))();}
 finally{await rm(dir,{recursive:true,force:true});}
});
test('asset digest uses standard SHA-256',()=>assert.equal(hash(Buffer.from('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));

test('remote timing defaults and configurable deadlines are bounded independently',async()=>{
 const defaults=await loadConfig('examples/fixture.config.json');assert.equal(defaults.remoteTimeoutMs,45000);assert.equal(defaults.operationTimeoutMs,180000);
 const dir=await mkdtemp(path.join(os.tmpdir(),'cargo-timing-'));const file=path.join(dir,'config.json');
 const {readFile}=await import('node:fs/promises');const base=JSON.parse(await readFile(new URL('../examples/fixture.config.json',import.meta.url),'utf8'));
 try {await writeFile(file,JSON.stringify({...base,remoteTimeoutMs:90000,operationTimeoutMs:300000}));const custom=await loadConfig(file);assert.equal(custom.remoteTimeoutMs,90000);assert.equal(custom.operationTimeoutMs,300000);
 for(const patch of [{remoteTimeoutMs:0},{operationTimeoutMs:600001}]){await writeFile(file,JSON.stringify({...base,...patch}));await assert.rejects(loadConfig(file));}
 }finally{await rm(dir,{recursive:true,force:true});}
});
