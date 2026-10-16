import {operationFailure} from './remote.mjs';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadManifest, decide, equal, hash, confined } from './model.mjs';
import { atomic, jsonRead, lock } from './storage.mjs';
import { CargoTextAdapter } from './native-text.mjs';
import { UIAdapter } from './browser.mjs';
export async function run(config, manifestFile, mode='plan', options={}) {
  const manifest=await loadManifest(config.workspaceRoot,manifestFile);
  const exported=JSON.parse(await readFile(await confined(config.workspaceRoot,manifestFile),'utf8'));
  let imported=0, unresolved=0;
  if (manifest.siteId !== config.siteId) throw new Error('Manifest siteId does not match configured target');
  if(config.mode==='cargo' && config.nativeTarget) { const validator=new CargoTextAdapter(config); for(const page of manifest.pages)validator.validatePage(page); }
  const release=await lock(config.profileDir);
  const runId=randomUUID(), reportPath=path.join(config.localRoot,'reports',`${runId}.json`);
  const namespace=hash({mode:config.mode,nativeTarget:config.nativeTarget??null,siteId:config.siteId,origin:new URL(config.baseUrl).origin,binding:config.bindingVersion,profile:config.profile}).slice(0,24);
  const statePath=path.join(config.localRoot,'state',`${namespace}.json`);
  const report={runId,mode,adapter:config.mode,started:new Date().toISOString(),events:[],conflicts:[],preserved:[],readback:{version:1,siteId:manifest.siteId,pages:[]}};
  const counts={created:0,updated:0,unchanged:0,preserved:0,conflicts:0,recovered:0};
  const adapter=options.adapter ?? (config.mode==='cargo' && config.nativeTarget ? new CargoTextAdapter(config) : new UIAdapter(config));
  let state, failure;
  try {
    state=await jsonRead(statePath,{version:1,baselines:{},pending:null});
    await options.control?.checkpoint({phase:'opening'});
    await adapter.open();
    // A prior uncertain write is inspected before any new writes or retries.
    if (state.pending) {
      const p=state.pending, probe={id:p.pageId,fields:p.field ? [p.field] : []};
      const remote=await adapter.read(probe);
      const actual=p.field ? remote?.[p.field.id] : remote !== null;
      if (equal(actual,p.target)) {
        counts.recovered++;
        if (mode==='reconcile') { if(p.field) state.baselines[p.key]={local:p.target,remote:p.target}; state.pending=null; await atomic(statePath,state); }
      } else if (equal(actual,p.before)) {
        if(mode==='reconcile') { state.pending=null; await atomic(statePath,state); }
      } else throw new Error('Previous write has an ambiguous outcome; inspect the saved journal and remote draft before continuing');
    }
    for (const page of manifest.pages) {
      await options.control?.checkpoint({phase:'page',page:page.id});
      let remote=await adapter.read(page);
      if (remote === null) {
        const hadBaseline=Object.keys(state.baselines).some(key=>key.startsWith(`${page.id}/`));
        if (hadBaseline) { counts.conflicts++; report.conflicts.push({page:page.id,reason:'Previously managed page was removed remotely'}); continue; }
        report.events.push({page:page.id,action:'create'}); counts.created++;
        if(mode==='reconcile') {
          state.pending={pageId:page.id,before:false,target:true}; await atomic(statePath,state);
          await adapter.create(page.id);
          remote=await adapter.read(page);
          if (remote===null) throw new Error('Created page did not survive reload');
          state.pending=null; await atomic(statePath,state);
        } else remote={};
      }
      const readPage={id:page.id,fields:[]}; report.readback.pages.push(readPage);
      for (const field of page.fields) {
        await options.control?.checkpoint({phase:'field',page:page.id,field:field.id});
        const key=`${page.id}/${field.id}`, before=remote[field.id], action=decide(field.value,before,state.baselines[key]);
        report.events.push({page:page.id,field:field.id,action});
        if (action==='conflict') {counts.conflicts++;report.conflicts.push({page:page.id,field:field.id,local:field.value,remote:before,baseline:state.baselines[key]});}
        else if(action==='preserve') {counts.preserved++;report.preserved.push({page:page.id,field:field.id,value:before});}
        else if(action==='equal') counts.unchanged++;
        else {
          counts.updated++;
          if(mode==='reconcile') {
            // Re-read just before mutation to catch concurrent client edits.
            const fresh=await adapter.read(page);
            if(fresh===null || !equal(fresh[field.id],before)) throw new Error('Remote content changed during reconciliation; rerun to re-plan');
            state.pending={pageId:page.id,key,field:{id:field.id,type:field.type},before,target:field.value}; await atomic(statePath,state);
            await adapter.write(page.id,field);
            if(options.afterWrite) await options.afterWrite({page,field});
            const verified=await adapter.read(page);
            if(verified===null || !equal(verified[field.id],field.value)) throw new Error('Saved field did not survive reload with the expected value');
            remote=verified;state.pending=null;
          }
        }
        const observed=remote[field.id];
        if(mode==='pull' && action==='preserve') {
          const target=exported.pages.find(p=>p.id===page.id).fields.find(f=>f.id===field.id);
          if(observed===undefined) unresolved++;
          else if(field.type==='image') {
            if(observed.sha256===field.value.sha256) {target.value.alt=observed.alt;imported++;}
            else unresolved++;
          } else {target.value=observed;imported++;}
        }

        readPage.fields.push({id:field.id,type:field.type,value:observed});
        if(mode==='reconcile' && (action==='equal'||action==='write')) {
          state.baselines[key]={local:field.value,remote:observed}; await atomic(statePath,state);
        }
      }
    }
  } catch(error) {
    failure=error;
    report.error={message:error.message};
    try {await adapter.screenshot(reportPath.replace('.json','.png'));} catch {}
  } finally {
    report.finished=new Date().toISOString();report.counts=counts;report.browserActions=adapter.actions ?? 0;
    try {await atomic(reportPath,report);if(mode==='pull'&&!failure)await atomic(reportPath.replace('.json','.manifest.json'),exported);} finally {try {await adapter.close();} finally {await release();}}
  }
  // No page bodies, raw DOM, screenshots, credentials or arbitrary error payloads in MCP output.
  return {runId,status:failure?operationFailure(failure).status:counts.conflicts?'conflicts':'ok',mode,adapter:config.mode,...counts,browserActions:report.browserActions,report:path.relative(config.localRoot,reportPath),...(mode==='pull'?{imported,unresolved,...(!failure?{manifestExport:path.relative(config.localRoot,reportPath.replace('.json','.manifest.json'))}:{})}:{}),...(failure?operationFailure(failure):{})};
}
