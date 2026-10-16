import {creationFailure,observeReadiness} from './remote.mjs';
import {columnSlotTarget} from './native-components.mjs';
import {z} from 'zod';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {atomic,jsonRead,lock} from './storage.mjs';
import {confined,equal,hash} from './model.mjs';
import {NativeMedia} from './native-media.mjs';
import {resolveManagedPage} from './managed-pages.mjs';
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine(v=>!['__proto__','constructor','prototype'].includes(v));
const nativePage=z.string().regex(/^[A-Z][0-9]+$/);
const mediaTarget=z.union([columnSlotTarget,z.object({pageKey:key,componentId:columnSlotTarget.shape.componentId,slot:columnSlotTarget.shape.slot}).strict().refine(v=>v.componentId!==undefined||['0','1'].includes(v.slot),'Explicit componentId required for slots beyond0/1'),z.object({pageId:nativePage}).strict(),z.object({pageKey:key}).strict()]);
export const MediaManifest=z.object({version:z.literal(1),siteId:key,images:z.array(z.object({key,path:z.string().min(1).max(1000),target:mediaTarget,placement:z.enum(['column','library']).optional()}).strict().refine(v=>v.placement==='library'?v.target.slot===undefined:v.target.slot!==undefined,'Library uploads omit slot; column insertion requires slot')).min(1).max(25)}).strict();
const placement=spec=>spec.placement??'column';
const readTarget=(driver,spec)=>placement(spec)==='library'?driver.readLibraryTarget(spec.target):driver.readTarget(spec.target);

export async function loadMedia(config,file){
 const bytes=await readFile(await confined(config.workspaceRoot,file));if(bytes.length>2_000_000)throw new Error('Media manifest exceeds 2MB');const data=MediaManifest.parse(JSON.parse(bytes));if(data.siteId!==config.siteId)throw new Error('Media siteId does not match config');
 const keys=new Set(),targets=new Set();for(const image of data.images){if(keys.has(image.key)||placement(image)==='column'&&targets.has(JSON.stringify(image.target)))throw new Error('Duplicate image key or target');keys.add(image.key);if(placement(image)==='column')targets.add(JSON.stringify(image.target));image.uploadPath=await confined(config.workspaceRoot,image.path);const content=await readFile(image.uploadPath);if(!content.length||content.length>20_000_000)throw new Error('Image must contain 1 byte–20MB');image.sha256=hash(content);image.extension=path.extname(image.path).toLowerCase();if(!['.png','.jpg','.jpeg','.webp','.gif','.svg'].includes(image.extension))throw new Error('Unsupported image extension');}
 return data;
}
// Driver captures the native uploaded media identity before insertion. A crash
// without captured identity cannot be repaired by guessing from gallery deltas.
export async function importMedia(config,file,{driver=new NativeMedia(config),control}={}){
 if(!driver)throw new Error('Native media driver is not configured');
 const manifest=await loadMedia(config,file);if(config.mode!=='cargo'||!config.nativeTarget)throw new Error('Native media requires a verified Cargo target');
 const release=await lock(config.profileDir),runId=randomUUID(),reportFile=path.join(config.localRoot,'reports',`${runId}.media.json`);
 const result={status:'ok',operation:'media-import',uploaded:0,inserted:0,unchanged:0,preserved:0,recovered:0},report={runId,images:[]};let activeEntry;
 try{
  await control?.checkpoint({phase:'opening'});await driver.open();const resolved=new Set();for(const spec of manifest.images){if(spec.target.pageKey)spec.target={pageId:await resolveManagedPage(config,driver.site.id,spec.target.pageKey),...(spec.target.slot===undefined?{}:{slot:spec.target.slot}),...(spec.target.componentId?{componentId:spec.target.componentId}:{})};if(placement(spec)==='column')spec.target=columnSlotTarget.parse(spec.target);if(placement(spec)==='column'&&driver.normalizeTarget){const normalized=await driver.normalizeTarget(spec.target);spec.target=normalized.target;spec.targetAliases=normalized.aliases??[];}const identity=JSON.stringify(spec.target);if(placement(spec)==='column'&&resolved.has(identity))throw new Error('Multiple image targets resolve to the same native Column');if(placement(spec)==='column')resolved.add(identity);}const stateFile=path.join(config.localRoot,'media',`${hash({profile:config.profile,siteId:driver.site.id})}.json`),state=await jsonRead(stateFile,{version:1,images:{}}),save=()=>atomic(stateFile,state);
  // Validate ownership and native target shapes for the whole batch before writes.
  let migrated=false;for(const spec of manifest.images){for(const entry of Object.values(state.images)){if(placement(spec)!=='column'||placement(entry)!=='column'||entry.target.pageId!==spec.target.pageId)continue;if((spec.targetAliases??[]).some(alias=>equal(alias,entry.target))){entry.target=spec.target;migrated=true;}else if(!!entry.target.componentId!==!!spec.target.componentId)throw new Error('Legacy image ownership cannot be resolved across multiple components');}const entry=Object.hasOwn(state.images,spec.key)?state.images[spec.key]:null;if(entry&&(entry.sha256!==spec.sha256||!equal(entry.target,spec.target)||placement(entry)!==placement(spec)))throw new Error('Image key already belongs to different bytes or target');if(placement(spec)==='column'&&Object.entries(state.images).some(([k,v])=>k!==spec.key&&placement(v)==='column'&&equal(v.target,spec.target)))throw new Error('Image target already belongs to another key');await readTarget(driver,spec);}
  if(migrated)await save();
  for(const spec of manifest.images){await control?.checkpoint({phase:'image',field:spec.key});let entry=Object.hasOwn(state.images,spec.key)?state.images[spec.key]:null;const existing=!!entry;let remote=await readTarget(driver,spec);
   if(!entry){if(remote!==null)throw new Error('Image insertion requires an empty native target');entry={phase:'preparing',sha256:spec.sha256,target:spec.target,...(placement(spec)==='library'?{placement:'library'}:{})};state.images[spec.key]=entry;await save();}
   activeEntry=entry;
   if(entry.phase==='preparing'&&!entry.nativeId){const content=await readFile(spec.uploadPath);if(hash(content)!==spec.sha256)throw new Error('Asset changed after validation; no upload attempted');await observeReadiness(()=>driver.upload({name:`cargo-mcp-${spec.sha256.slice(0,16)}-${spec.key}${spec.extension}`,bytes:content},async nativeId=>{entry.nativeId=z.string().regex(/^[A-Z][0-9]+$/).parse(nativeId);entry.phase='uploaded';await save();},async()=>{entry.phase='uploading';await save();}), 'Cargo image upload is awaiting readiness or confirmation');result.uploaded++;}

   if(!entry.nativeId)throw new Error('Upload outcome has no captured identity; no automatic retry');
   if(entry.integrityFailure)throw new Error('Prior image insertion preservation check failed; inspect neighboring content and saved report before recovery');
   await driver.verifyAsset(entry.nativeId);
   if(placement(spec)==='library'){
    const ready=entry.phase==='verified';if(ready)result.unchanged++;else{entry.phase='verified';await save();if(existing)result.recovered++;}
    report.images.push({key:spec.key,nativeId:entry.nativeId,target:spec.target,placement:'library',status:ready?'unchanged':existing?'recovered':'uploaded'});continue;
   }
   remote=await readTarget(driver,spec);
   if(entry.phase==='verified'){
    if(remote===entry.nativeId)result.unchanged++;else result.preserved++;
    report.images.push({key:spec.key,nativeId:entry.nativeId,target:spec.target,status:remote===entry.nativeId?'unchanged':'preserved',remote});continue;
   }
   if(remote===entry.nativeId){entry.phase='verified';await save();result.recovered++;report.images.push({key:spec.key,nativeId:entry.nativeId,status:'recovered'});continue;}
   if(remote!==null)throw new Error('Native target acquired other content; refusing image replacement');
   if(entry.phase==='inserting')throw new Error('Image insertion outcome is unresolved; no automatic repeat');
   entry.phase='inserting';await save();try{await driver.insert(spec.target,entry.nativeId);}catch(error){if(error.code==='NATIVE_PRESERVATION_FAILED'){entry.integrityFailure={message:error.message,report:path.relative(config.localRoot,reportFile)};await save();}throw error;}remote=await readTarget(driver,spec);
   if(remote!==entry.nativeId)throw new Error('Native image did not persist after insertion');entry.phase='verified';await save();result.inserted++;report.images.push({key:spec.key,nativeId:entry.nativeId,target:spec.target,status:'inserted'});
  }
 }catch(error){Object.assign(result,creationFailure(error,activeEntry,'phase','nativeId'));if(error.code==='JOB_CANCELLED')result.status='cancelled';}
 finally{result.browserWrites=driver.actions;result.report=path.relative(config.localRoot,reportFile);report.result=result;try{await atomic(reportFile,report);}finally{try{await driver.close();}finally{await release();}}}
 return result;
}

export function registerMedia(server,configLoader){server.registerTool('cargo_media_import',{description:'Upload a batch of local images to native page libraries, optionally inserting media into explicitly empty managed Columns. Captured media IDs, stable keys, independent reload verification and client replacement preservation. No arbitrary content replacement or publishing.',inputSchema:z.object({manifest:z.string().min(1).max(500)}),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}},async({manifest})=>{try{const result=await importMedia(await configLoader(),manifest);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});}
