import {loadFonts,importFonts,snapshotFonts} from './fonts.mjs';
import {loadFiles,importFiles,snapshotFiles} from './files.mjs';
import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {z} from 'zod';
import {confined,hash} from './model.mjs';
import {atomic} from './storage.mjs';
import {loadComposition,compose} from './compose.mjs';
import {loadMedia,importMedia} from './media.mjs';
import {loadActions,runActions} from './actions.mjs';

const file=z.string().min(1).max(1000);
export const Workflow=z.object({version:z.literal(1),siteId:z.string(),composition:file.optional(),fonts:file.optional(),files:file.optional(),media:file.optional(),actions:file.optional()}).strict().refine(v=>v.composition||v.fonts||v.files||v.media||v.actions,'At least one stage required');
// Validate every stage before the first browser mutation. Paths use workspaceRoot.
export async function loadWorkflow(config,source){
 const bytes=await readFile(await confined(config.workspaceRoot,source));if(bytes.length>2000000)throw new Error('Workflow exceeds 2MB');
 const spec=Workflow.parse(JSON.parse(bytes)),stages={};
 if(spec.siteId!==config.siteId)throw new Error('Workflow siteId does not match config');
 for(const name of ['composition','fonts','files','media','actions'])if(spec[name]){
  const data=name==='fonts'?await loadFonts(config,spec[name]):name==='files'?await loadFiles(config,spec[name]):name==='composition'?await loadComposition(config.workspaceRoot,spec[name]):name==='media'?await loadMedia(config,spec[name]):await loadActions(config,spec[name]);
  if(data.siteId!==spec.siteId)throw new Error('Workflow stage siteId mismatch');stages[name]=data;
 }
 if(stages.composition&&stages.media){const pages=new Map(stages.composition.pages.map(p=>[p.key,p]));for(const image of stages.media.images){if(image.placement==='library')continue;const page=pages.get(image.target.pageKey);if(page&&image.target.componentId!==undefined)throw new Error('Workflow explicit media components conflict with composition-owned structure');if(page&&!(page.mediaSlots??[]).includes(image.target.slot==='0'?'left':'right'))throw new Error('Workflow image targets a composition column not reserved for media');}}
 if(stages.composition&&stages.actions){const pages=new Map(stages.composition.pages.map(p=>[p.key,p]));for(const op of stages.actions.actions){const page=pages.get(op.target.pageKey);if(!page)continue;if(op.action.startsWith('video.'))throw new Error('Video actions require standalone pages outside composition ownership');if(op.action==='columns.create'||op.target.componentId!==undefined)throw new Error('Workflow explicit components conflict with composition-owned structure; use standalone pages/actions');if(op.action.startsWith('galleries.')&&!(page.gallerySlots??[]).includes(op.target.slot==='0'?'left':'right'))throw new Error('Workflow gallery targets a column not reserved for galleries');if(/^(clock|marquee)\./.test(op.action)&&page.widgetSlots?.[op.target.slot==='0'?'left':'right']!==op.action.split('.')[0])throw new Error('Workflow widget targets a column not reserved for its widget kind');if(['text.rich_edit','text.format','text.list','text.align','text.style_apply','links.external','links.email','links.remove','links.page'].includes(op.action)&&!(page.richSlots??[]).includes(op.target.slot==='0'?'left':'right'))throw new Error('Workflow rich text targets a column not reserved for rich content');if(op.action==='pages.rename'&&op.value!==page.title||op.action==='columns.count'&&op.value.count!==2||op.action==='code.page_html')throw new Error('Workflow action conflicts with composition-owned title or structure');}}
 return {version:1,siteId:spec.siteId,stages};
}
export async function snapshotMedia(config,data,directory){
 const manifest=structuredClone(data);await mkdir(directory,{recursive:true,mode:0o700});
 for(const image of manifest.images){const bytes=await readFile(image.uploadPath);if(hash(bytes)!==image.sha256)throw new Error('Asset changed during workflow snapshot');const target=path.join(directory,`asset-${image.sha256}${image.extension}`);await confined(config.localRoot,directory);await writeFile(target,bytes,{mode:0o600});image.path=target;delete image.uploadPath;delete image.sha256;delete image.extension;}
 return manifest;
}
export async function snapshotWorkflow(config,data,directory){
 const descriptor={version:1,siteId:data.siteId};
 for(const [name,stage]of Object.entries(data.stages)){const target=path.join(directory,`${name}.json`);await mkdir(directory,{recursive:true,mode:0o700});await confined(config.localRoot,directory);await atomic(target,name==='fonts'?await snapshotFonts(config,stage,directory):name==='files'?await snapshotFiles(config,stage,directory):name==='media'?await snapshotMedia(config,stage,directory):stage);descriptor[name]=target;}
 return descriptor;
}
export async function runWorkflow(config,file,{control,execute}={}){
 const data=await loadWorkflow(config,file),spec=Workflow.parse(JSON.parse(await readFile(await confined(config.workspaceRoot,file))));
 const results=[],result={status:'ok',operation:'workflow',completed:0,browserWrites:0};
 for(const name of ['composition','fonts','files','media','actions'])if(data.stages[name]){
  await control?.checkpoint({phase:`workflow-${name}`});
  const out=execute?await execute(name,spec[name],control):name==='fonts'?await importFonts(config,spec[name],{control}):name==='files'?await importFiles(config,spec[name],{control}):name==='composition'?await compose(config,spec[name],{control}):name==='media'?await importMedia(config,spec[name],{control}):await runActions(config,spec[name],{control});
  results.push({stage:name,...out});result.browserWrites+=out.browserWrites??0;
  // A conflict or preserved client change needs attention, never further writes.
  if(out.status!=='ok'||out.preserved){result.status=out.status==='ok'?'conflict':out.status;if(out.retryable===true){result.retryable=true;result.phase=out.phase;}result.message=`Stopped at ${name}; inspect stage report`;break;}result.completed++;
 }
 return {...result,stages:results};
}
