import {importFonts} from './fonts.mjs';
import {importFiles} from './files.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomic, jsonRead, lock } from './storage.mjs';
import { run } from './engine.mjs';
import { compose } from './compose.mjs';
import { runActions } from './actions.mjs';
import {importMedia} from './media.mjs';
import {runWorkflow} from './workflow.mjs';

async function executeOperation(config,manifest,operation,control){
 return operation==='fonts-import'?importFonts(config,manifest,{control}):operation==='files-import'?importFiles(config,manifest,{control}):operation==='workflow'?runWorkflow(config,manifest,{control}):operation==='media-import'?importMedia(config,manifest,{control}):operation==='compose'?compose(config,manifest,{control}):operation==='actions-apply'?runActions(config,manifest,{mode:'apply',control}):run(config,manifest,'reconcile',{control});
}
export async function runJob(directory,{execute=executeOperation,heartbeatMs=3000}={}){
 const dir=path.resolve(directory),file=path.join(dir,'job.json');
 const release=await lock(path.join(dir,'worker'));
 let timer,queue=Promise.resolve(),job,cancelObserved=false,signalCancel=false;
 const save=()=>{job.updated=new Date().toISOString();const snapshot=structuredClone(job);queue=queue.then(()=>atomic(file,snapshot));return queue;};
 const requestCancel=()=>{signalCancel=true;};
 process.on('SIGTERM',requestCancel);process.on('SIGINT',requestCancel);
 try{
  job=await jsonRead(file);if(!job||job.status!=='queued')throw new Error('Worker requires a queued durable job');
  const config=await jsonRead(path.join(dir,'config.json'));
  job.status='running';job.pid=process.pid;job.progress={phase:'starting',steps:job.progress?.steps??0};await save();
  timer=setInterval(()=>{save().catch(()=>{});},heartbeatMs);timer.unref();
  const control={checkpoint:async progress=>{
   job.progress={phase:String(progress.phase).slice(0,40),steps:job.progress.steps+1,...(progress.page?{page:String(progress.page).slice(0,80)}:{}),...(progress.field?{field:String(progress.field).slice(0,80)}:{})};await save();
   if(signalCancel||await jsonRead(path.join(dir,'cancel.json'))){cancelObserved=true;throw new Error('Job cancellation requested at a safe checkpoint');}
  }};
  job.result=await execute(config,path.join(dir,'manifest.json'),job.operation,control);
  job.status=cancelObserved?'cancelled':job.result.status==='ok'?'succeeded':['conflict','conflicts'].includes(job.result.status)?'conflicts':'failed';
  if(job.status==='failed')job.error=job.result.message??'Operation blocked; inspect result report';
 }catch(error){if(job){job.status=cancelObserved?'cancelled':'failed';job.error=error.message.slice(0,300);}}
 finally{
  clearInterval(timer);process.off('SIGTERM',requestCancel);process.off('SIGINT',requestCancel);
  try{if(job){job.finished=new Date().toISOString();await save();}await queue;}finally{await release();}
 }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{if(!process.argv[2])throw new Error('Missing job directory');await runJob(process.argv[2]);}catch{process.exitCode=1;}
}
