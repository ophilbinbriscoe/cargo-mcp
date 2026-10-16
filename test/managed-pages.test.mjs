import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {atomic} from '../src/storage.mjs';
import {hash} from '../src/model.mjs';
import {resolveManagedPage} from '../src/managed-pages.mjs';

async function fixture(t){
 const localRoot=await mkdtemp(path.join(os.tmpdir(),'cargo-page-keys-'));t.after(()=>rm(localRoot,{recursive:true,force:true}));
 const config={localRoot,profile:'test',nativeTarget:'draft',siteId:'example'},prefix=path.join(localRoot,'tree',hash({profile:'test',siteId:'123'}));
 return {config,pages:prefix+'-pages.json',duplicates:prefix+'-duplicates.json',sets:prefix+'.json',composition:path.join(localRoot,'compose',hash({profile:'test',nativeTarget:'draft',siteId:'example',version:1})+'.json')};
}
test('page keys resolve verified standalone and duplicate pages without a composer dependency',async t=>{
 const f=await fixture(t);await atomic(f.pages,{pages:{blank:{status:'verified',kind:'page',id:'P1'}}});await atomic(f.duplicates,{requests:{copy:{status:'verified',kind:'page',id:'P2'}}});
 assert.equal(await resolveManagedPage(f.config,'123','blank'),'P1');assert.equal(await resolveManagedPage(f.config,'123','copy'),'P2');
 await assert.rejects(resolveManagedPage(f.config,'other','blank'),/missing/);await assert.rejects(resolveManagedPage({...f.config,profile:'other'},'123','blank'),/missing/);
 await atomic(f.sets,{sets:{set:{status:'verified',kind:'set',id:'S1'}}});await assert.rejects(resolveManagedPage(f.config,'123','set'),/missing/);
});
test('ambiguous, incomplete, wrong-site and invalid page mappings never select a convenient fallback',async t=>{
 const f=await fixture(t);await atomic(f.pages,{pages:{same:{status:'verified',kind:'page',id:'P1'}}});await atomic(f.duplicates,{requests:{same:{status:'verified',kind:'page',id:'P2'}}});
 await assert.rejects(resolveManagedPage(f.config,'123','same'),/ambiguous/);
 await atomic(f.duplicates,{requests:{same:{status:'captured',kind:'page',id:'P1'}}});await assert.rejects(resolveManagedPage(f.config,'123','same'),/incomplete/);
 await atomic(f.duplicates,{requests:{same:{status:'verified',kind:'page',id:'P1'}}});assert.equal(await resolveManagedPage(f.config,'123','same'),'P1');
 await atomic(f.composition,{nativeSiteId:'wrong',pages:{same:{phase:'ready',id:'P1'}}});await assert.rejects(resolveManagedPage(f.config,'123','same'),/verified native site/);
 await atomic(f.composition,{nativeSiteId:'123',pages:{same:{phase:'ready',id:'P1'}}});assert.equal(await resolveManagedPage(f.config,'123','same'),'P1');
 await atomic(f.pages,{pages:{same:{status:'verified',kind:'set',id:'S1'}}});await assert.rejects(resolveManagedPage(f.config,'123','same'),/incomplete/);
 await assert.rejects(resolveManagedPage(f.config,'123','__proto__'),/Invalid/);
});
