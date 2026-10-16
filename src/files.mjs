import {creationFailure,observeReadiness} from './remote.mjs';
import {z} from 'zod';
import path from 'node:path';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {atomic,jsonRead,lock} from './storage.mjs';
import {confined,hash} from './model.mjs';
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine(v=>!['__proto__','constructor','prototype'].includes(v));
export const FilesManifest=z.object({version:z.literal(1),siteId:key,files:z.array(z.object({key,path:z.string().min(1).max(1000)}).strict()).min(1).max(25)}).strict();
export function nativeFileURL(raw){const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='freight.cargo.site'||u.port||u.username||u.password||u.search||u.hash)throw new Error('Unrecognized native file URL');return u.href;}
const registryPath=(config,siteId)=>path.join(config.localRoot,'files',hash({profile:config.profile,siteId})+'.json');
export async function resolveManagedFile(config,siteId,fileKey){
 key.parse(fileKey);const state=await jsonRead(registryPath(config,siteId),{version:1,files:{}}),entry=Object.hasOwn(state.files,fileKey)?state.files[fileKey]:null;
 if(entry?.phase!=='verified'||!entry.url)throw new Error('Managed file has no verified native identity for this profile and site');
 return {url:nativeFileURL(entry.url),name:entry.name,sha256:entry.sha256};
}
export async function loadFiles(config,file){
 const bytes=await readFile(await confined(config.workspaceRoot,file));if(bytes.length>2000000)throw new Error('File manifest exceeds2MB');const data=FilesManifest.parse(JSON.parse(bytes));if(data.siteId!==config.siteId)throw new Error('File manifest siteId does not match config');
 const keys=new Set();for(const item of data.files){if(keys.has(item.key))throw new Error('Duplicate file key');keys.add(item.key);item.uploadPath=await confined(config.workspaceRoot,item.path);const bytes=await readFile(item.uploadPath);if(!bytes.length||bytes.length>250000000)throw new Error('File must contain1byte–250MB');item.sha256=hash(bytes);item.extension=path.extname(item.path).toLowerCase();if(!['.pdf','.mp4','.mp3','.woff','.woff2','.otf','.ttf','.txt','.zip'].includes(item.extension))throw new Error('Unsupported library file extension');}return data;
}
export async function snapshotFiles(config,data,directory){
 await mkdir(directory,{recursive:true,mode:0o700});await confined(config.localRoot,directory);const snapshot=structuredClone(data);
 for(const item of snapshot.files){const bytes=await readFile(item.uploadPath);if(hash(bytes)!==item.sha256)throw new Error('File changed during snapshot');const filename=path.join(directory,`file-${item.sha256}${item.extension}`);await writeFile(filename,bytes,{mode:0o600});item.path=filename;delete item.uploadPath;delete item.sha256;delete item.extension;}return snapshot;
}
export async function importFiles(config,file,{driver,control}={}){
 const manifest=await loadFiles(config,file);if(config.mode!=='cargo'||!config.nativeTarget)throw new Error('Files require a verified native Cargo target');
 driver??=new (await import('./native-files.mjs')).NativeFiles(config);
 const release=await lock(config.profileDir),runId=randomUUID(),reportFile=path.join(config.localRoot,'reports',runId+'.files.json'),result={status:'ok',operation:'files-import',uploaded:0,unchanged:0,recovered:0},report={runId,files:[]};let activeEntry;
 try{
  await control?.checkpoint({phase:'opening'});await driver.open();const stateFile=registryPath(config,driver.site.id),state=await jsonRead(stateFile,{version:1,files:{}}),save=()=>atomic(stateFile,state);
  for(const item of manifest.files){const prior=Object.hasOwn(state.files,item.key)?state.files[item.key]:null;if(prior&&prior.sha256!==item.sha256)throw new Error('File key already belongs to different bytes');}
  for(const item of manifest.files){await control?.checkpoint({phase:'file',field:item.key});let entry=Object.hasOwn(state.files,item.key)?state.files[item.key]:null;const existing=!!entry;
   if(!entry){entry={phase:'preparing',sha256:item.sha256,name:`cargo-mcp-${item.sha256.slice(0,16)}-${item.key}${item.extension}`};state.files[item.key]=entry;await save();}
   activeEntry=entry;
   if(entry.phase==='preparing'&&!entry.url){const bytes=await readFile(item.uploadPath);if(hash(bytes)!==item.sha256)throw new Error('File changed before upload');await observeReadiness(()=>driver.upload({name:entry.name,bytes},async url=>{entry.url=nativeFileURL(url);entry.phase='captured';await save();},async()=>{entry.phase='uploading';await save();}), 'Cargo file upload is awaiting readiness or confirmation');result.uploaded++;}

   if(!entry.url)throw new Error('File upload outcome has no captured URL; no automatic retry');entry.url=nativeFileURL(entry.url);await driver.verify(entry.name,entry.url);
   if(entry.phase==='verified')result.unchanged++;else{entry.phase='verified';await save();if(existing)result.recovered++;}report.files.push({key:item.key,url:entry.url});
  }
 }catch(error){Object.assign(result,creationFailure(error,activeEntry,'phase','url'));if(error.code==='JOB_CANCELLED')result.status='cancelled';report.error=error.message;}
 finally{result.browserWrites=driver.actions;report.result=result;try{await atomic(reportFile,report);}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}

export function registerFiles(server,configLoader){server.registerTool('cargo_files_import',{description:'Upload local files through Cargo File Library with stable keys, captured native URLs, independent verification and no automatic retries of unknown outcomes. Full URLs stay in local reports.',inputSchema:z.object({manifest:z.string().min(1).max(500)}),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}},async({manifest})=>{try{const result=await importFiles(await configLoader(),manifest);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});}
