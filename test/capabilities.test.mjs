import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { capabilities } from '../src/capabilities.mjs';

test('catalog has unique action IDs, sources and honest executable scopes', async () => {
  const catalog = JSON.parse(await readFile(new URL('../action-catalog.json', import.meta.url), 'utf8'));
  const ids = catalog.actions.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const a of catalog.actions) {
    assert.ok(a.id.startsWith(`${a.area}.`));
    assert.ok(['planned', 'in_progress', 'verified'].includes(a.implementation));
    assert.ok(a.sources.length || a.uiEvidence.length || a.evidence === 'requirement' || a.area === 'sync');
    if (a.implementation === 'verified') { assert.ok(a.tool, a.id); assert.ok(a.scope, a.id); }
    if (['publish', 'money', 'message', 'account', 'delete', 'external'].includes(a.effect)) assert.equal(a.execution, 'separate_explicit_operation');
  }
});

test('capability discovery stays bounded and supports stable filtering and pagination', async () => {
  const summary = await capabilities();
  assert.ok(summary.total > 200);
  assert.equal(summary.actions, undefined);
  assert.ok(Buffer.byteLength(JSON.stringify(summary)) < 2000);
  const first = await capabilities({ status: 'planned', limit: 3 });
  const second = await capabilities({ status: 'planned', limit: 3, offset: first.nextOffset });
  assert.equal(first.actions.length, 3);
  assert.ok(second.actions.every(a => !first.actions.some(b => a.id === b.id)));
  const found = await capabilities({ query: 'sites.create', details: true });
  assert.deepEqual(found.actions.map(a => a.id), ['sites.create']);
  assert.ok(found.actions[0].scope.includes('Blank'));
  for (const area of summary.areas) {
    const result = await capabilities({ area, details: true, limit: 20 });
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 16000, area);
    assert.ok(result.actions.every(a => a.id.startsWith(area + '.')));
  }
  await assert.rejects(capabilities({ area: 'nonexistent' }), /Unknown area/);
  await assert.rejects(capabilities({ limit: 500 }));
  await assert.rejects(capabilities({ offset: -1 }));
});

test('single-contract discovery returns exact typed fields without an entire catalog or browser call',async()=>{
 const result=await capabilities({contract:'pages.rename'});assert.equal(result.id,'pages.rename');assert.equal(result.readOnly,false);assert.equal(result.value.type,'string');assert.equal(result.target.oneOf.length,2);assert.equal(result.target.oneOf[1].properties.pageKey.type,'string');assert.ok(JSON.stringify(result).length<2500);
 const read=await capabilities({contract:'sites.list'});assert.equal(read.readOnly,true);assert.equal(read.value,undefined);
 const absent=await capabilities({contract:'not.an.action'});assert.equal(absent.executable,false);
 const size=await capabilities({contract:'images.size'});const variants=size.target.anyOf.flatMap(v=>v.oneOf??[v]);assert.ok(variants.some(v=>v.properties.pageKey&&v.properties.assetKey));assert.ok(variants.some(v=>v.properties.pageKey&&v.properties.slot));
 const replace=await capabilities({contract:'images.replace'});assert.ok(replace.value.oneOf.some(v=>v.properties.assetKey));
 const gallery=await capabilities({contract:'galleries.mode'}),alias=await capabilities({contract:'galleries.type'});assert.equal(alias.status,gallery.status);assert.equal(alias.scope,gallery.scope);assert.deepEqual(alias.value,gallery.value);
 const font=await capabilities({contract:'fonts.select'});assert.equal(font.value.oneOf.length,2);const keyedFont=font.value.oneOf.find(v=>v.properties.fontKey);assert.deepEqual(keyedFont.required,['fontKey']);assert.equal(keyedFont.additionalProperties,false);assert.equal(keyedFont.properties.fontId,undefined);assert.equal(keyedFont.properties.fontKey.pattern,'^[a-zA-Z0-9_-]{1,80}$');
});

test('every registered action exposes bounded serializable contract discovery',async()=>{
 const {actionContracts}=await import('../src/actions.mjs');
 for(const id of Object.keys(actionContracts)){
  const contract=await capabilities({contract:id});
  assert.equal(contract.id,id);assert.ok(contract.target,id);
  assert.equal(contract.readOnly,!!actionContracts[id].readOnly,id);
  assert.ok(Buffer.byteLength(JSON.stringify(contract))<20000,id);
 }
});

test('style references expose stable key alternatives without native selector requirements',async()=>{
 for(const id of ['fonts.select','styles.edit']){
  const result=await capabilities({contract:id});
  const keyed=result.target.oneOf.find(v=>v.properties.styleKey);
  assert.ok(keyed,id);assert.ok(keyed.required.includes('styleKey'));
  assert.equal(keyed.properties.styleId,undefined);assert.equal(keyed.properties.style,undefined);
  assert.equal(keyed.additionalProperties,false);
 }
 const apply=await capabilities({contract:'text.style_apply'});
 const keyed=apply.value.oneOf.find(v=>v.properties.styleKey);
 assert.ok(keyed);assert.ok(keyed.required.includes('styleKey'));assert.equal(keyed.properties.style,undefined);
});

test('video discovery exposes file keys and nullable native insertion preconditions',async()=>{
 const result=await capabilities({contract:'video.insert'});
 const keyed=result.value.oneOf.find(v=>v.properties.fileKey);assert.ok(keyed);assert.equal(keyed.properties.assetId,undefined);assert.deepEqual(keyed.required,['fileKey']);assert.equal(keyed.additionalProperties,false);
 const variants=result.expected.anyOf.flatMap(v=>v.oneOf??[v]);assert.ok(variants.some(v=>v.type==='null'));assert.ok(variants.some(v=>v.properties?.fileKey));
 const settings=await capabilities({contract:'video.settings'});assert.equal(settings.value.properties.defaultControls,undefined);assert.deepEqual(Object.keys(settings.value.properties).sort(),['autoplay','loop','muted']);
});
