import {creationOperations,loadCreation} from './creation-jobs.mjs';
import {loadFonts,snapshotFonts} from './fonts.mjs';
import {loadFiles,snapshotFiles} from './files.mjs';
import path from 'node:path';
import { readFile, mkdir, unlink, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { atomic, jsonRead, lock } from './storage.mjs';
import { confined, hash, loadManifest } from './model.mjs';
import { loadComposition } from './compose.mjs';
import { loadActions } from './actions.mjs';
import {loadMedia} from './media.mjs';
import {loadWorkflow,snapshotWorkflow,snapshotMedia} from './workflow.mjs';

const active = new Set(['queued','running','waiting']);
const terminal = new Set(['succeeded','conflicts','failed','cancelled','interrupted','deferred']);
const idPattern = /^[a-f0-9]{40}$/;
export const jobInput = z.object({requestKey:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),operation:z.enum(['reconcile','compose','actions-apply','media-import','files-import','fonts-import','workflow',...creationOperations]),manifest:z.string().min(1).max(500)}).strict();
const jobIdInput = z.object({jobId:z.string().regex(idPattern)}).strict();
const directory=(config,id)=>{if(!idPattern.test(id))throw new Error('Invalid jobId');return path.join(config.localRoot,'jobs',id);};
const alive=pid=>{if(!Number.isSafeInteger(pid)||pid<1)return false;try{process.kill(pid,0);return true;}catch(e){return e.code==='EPERM';}};
const scope=config=>hash({mode:config.mode,siteId:config.siteId,profile:config.profile,nativeTarget:config.nativeTarget??null,profileDir:config.profileDir});
async function record(config,id){const dir=directory(config,id),job=await jsonRead(path.join(dir,'job.json'));if(!job||job.scope!==scope(config))throw new Error('Job not found in configured target');return {dir,job};}
async function readStatus(config,id){
 const {dir,job}=await record(config,id);const cancellation=await jsonRead(path.join(dir,'cancel.json'));
 const lease=await jsonRead(path.join(dir,'worker','operation.lock'));
 let status=job.status;
 if(active.has(status)){
  const pid=lease?.pid??job.pid;
  if(pid&&!alive(pid))status='interrupted';
  else if(!pid&&Date.now()-Date.parse(job.updated)>30000)status='interrupted';
 }
 return {dir,job,status,cancellation,lease};
}
function compact(id,info){
 const {job,status,cancellation}=info;
 return {jobId:id,status,cancelRequested:!!cancellation,operation:job.operation,...(job.attempts?{attempts:job.attempts}:{}),...(job.nextAttemptAt?{nextAttemptAt:job.nextAttemptAt}:{}),progress:job.progress??{phase:'queued',steps:0},...(job.result?{result:job.result}:{}),...(job.error?{message:job.error.slice(0,300)}:{}),artifacts:`jobs/${id}`};
}
export async function jobStatus(config,id){return compact(id,await readStatus(config,id));}
async function launch(dir){
 const child=spawn(process.execPath,[fileURLToPath(new URL('./job-worker.mjs',import.meta.url)),dir],{detached:true,stdio:'ignore',env:process.env});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
 return child.pid;
}
export async function startJob(config,input,{launchWorker=launch}={}){
 input=jobInput.parse(input);
 // Validate the complete request before creating a durable job or spawning.
 const validated=creationOperations.includes(input.operation)?await loadCreation(config,input.manifest,input.operation):input.operation==='fonts-import'?await loadFonts(config,input.manifest):input.operation==='files-import'?await loadFiles(config,input.manifest):input.operation==='workflow'?await loadWorkflow(config,input.manifest):input.operation==='media-import'?await loadMedia(config,input.manifest):input.operation==='compose'?await loadComposition(config.workspaceRoot,input.manifest):input.operation==='actions-apply'?await loadActions(config,input.manifest):await loadManifest(config.workspaceRoot,input.manifest);
 if(validated.siteId!==config.siteId)throw new Error('Manifest siteId does not match configured target');
 if(['compose','actions-apply','media-import','files-import','fonts-import','workflow','create-page','create-set','duplicate-page'].includes(input.operation)&&(config.mode!=='cargo'||!config.nativeTarget))throw new Error('Native jobs require cargo mode and nativeTarget');
 if(creationOperations.includes(input.operation)&&config.mode!=='cargo')throw new Error('Creation jobs require cargo mode');
 const manifest=structuredClone(validated);
 const assets=[];
 for(const page of manifest.pages??[])for(const field of page.fields??[])if(field.type==='image'){
  const asset=await readFile(field.uploadPath);const digest=hash(asset);if(asset.length>20_000_000||digest!==field.value.sha256)throw new Error('Asset changed during job snapshot; retry with stable source files');assets.push({field,bytes:asset,digest,extension:path.extname(field.uploadPath).slice(0,12)});
 }
 const digest=hash({config,operation:input.operation,manifest,assets:assets.map(a=>a.digest)});
 const jobId=hash({scope:scope(config),requestKey:input.requestKey}).slice(0,40),dir=directory(config,jobId);
 const release=await lock(path.join(dir,'control'));
 try{
  const existing=await jsonRead(path.join(dir,'job.json'));
  if(existing){if(existing.digest!==digest)throw new Error('Job requestKey already belongs to different content or configuration');return compact(jobId,await readStatus(config,jobId));}
  // Job state belongs to the installation, independently of the caller's input
  // workspace. Workers are confined to their complete immutable snapshot.
  await confined(config.localRoot,dir);
  // Snapshot source and image bytes so a queued job cannot consume later edits.
  for(const asset of assets){const file=path.join(dir,`asset-${asset.digest}${asset.extension}`);await mkdir(dir,{recursive:true,mode:0o700});await writeFile(file,asset.bytes,{mode:0o600});asset.field.value={path:file,alt:asset.field.value.alt};delete asset.field.uploadPath;}
  await atomic(path.join(dir,'manifest.json'),input.operation==='fonts-import'?await snapshotFonts(config,manifest,dir):input.operation==='files-import'?await snapshotFiles(config,manifest,dir):input.operation==='workflow'?await snapshotWorkflow(config,manifest,dir):input.operation==='media-import'?await snapshotMedia(config,manifest,dir):manifest);
  await confined(config.localRoot,path.join(dir,'manifest.json'));
  await atomic(path.join(dir,'config.json'),{...config,workspaceRoot:dir});
  const job={version:1,scope:scope(config),digest,requestKey:input.requestKey,operation:input.operation,status:'queued',updated:new Date().toISOString(),progress:{phase:'queued',steps:0}};
  await atomic(path.join(dir,'job.json'),job);
  try{await launchWorker(dir);}catch(e){job.status='failed';job.error=`Worker launch failed: ${e.message}`;await atomic(path.join(dir,'job.json'),job);}
  return compact(jobId,{job,status:job.status});
 }finally{await release();}
}
export async function cancelJob(config,id){
 const info=await readStatus(config,id);
 if(active.has(info.status))await atomic(path.join(info.dir,'cancel.json'),{requested:new Date().toISOString()});
 return jobStatus(config,id);
}
export async function resumeJob(config,id,{launchWorker=launch}={}){
 const {dir}=await record(config,id),release=await lock(path.join(dir,'control'));
 try{
  const info=await readStatus(config,id);
  if(active.has(info.status))return compact(id,info);
  if(!terminal.has(info.status)||info.status==='succeeded'||info.status==='conflicts')throw new Error('Only interrupted, cancelled, deferred or failed jobs can resume');
  if(info.lease&&alive(info.lease.pid))throw new Error('Worker is still alive; refusing concurrent resume');
  // Never erase a browser lock. It may protect a still-running Chromium after
  // a hard crash; the documented stale-lock inspection remains necessary.
  if(await jsonRead(path.join(config.profileDir,'operation.lock')))throw new Error('Profile remains locked; inspect prior worker/Chromium before stale-lock recovery');
  if(info.lease)await unlink(path.join(dir,'worker','operation.lock'));
  await unlink(path.join(dir,'cancel.json')).catch(e=>{if(e.code!=='ENOENT')throw e;});
  const job={...info.job,status:'queued',pid:null,updated:new Date().toISOString(),progress:{...info.job.progress,phase:'resuming'}};delete job.result;delete job.error;delete job.nextAttemptAt;delete job.finished;
  await atomic(path.join(dir,'job.json'),job);await launchWorker(dir);
  return compact(id,{job,status:job.status});
 }finally{await release();}
}
export function registerJobs(server,configLoader){
 const methods={cargo_job_start:{schema:jobInput,fn:(c,args)=>startJob(c,args),description:'Start one durable background reconcile, compose, fonts-import, files-import, media-import, actions-apply, native creation or ordered workflow batch. Stable request key prevents duplicate jobs; input/assets are snapshotted. Returns immediately with bounded status.'},cargo_job_status:{schema:jobIdInput,fn:(c,{jobId})=>jobStatus(c,jobId),description:'Read bounded durable job progress/result; survives MCP server restart. Does not open a browser.'},cargo_job_cancel:{schema:jobIdInput,fn:(c,{jobId})=>cancelJob(c,jobId),description:'Request cooperative cancellation at the next safe field/page checkpoint. Current save and native initialization finish first; journals and profile locks are preserved.'},cargo_job_resume:{schema:jobIdInput,fn:(c,{jobId})=>resumeJob(c,jobId),description:'Resume a deferred, failed, cancelled or interrupted job using its original snapshots and existing journals. Never clears a browser profile lock automatically.'}};
 for(const [name,{schema,fn,description}]of Object.entries(methods))server.registerTool(name,{description,inputSchema:schema,annotations:{readOnlyHint:name==='cargo_job_status',destructiveHint:['cargo_job_start','cargo_job_resume'].includes(name),idempotentHint:true,openWorldHint:name!=='cargo_job_status'}},async args=>{try{return {content:[{type:'text',text:JSON.stringify(await fn(await configLoader(),args))}]};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
}
