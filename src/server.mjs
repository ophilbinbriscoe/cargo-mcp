import {registerHandoff} from './handoff.mjs';
import {registerFonts} from './fonts.mjs';
import {createStyle,createStyleInput,duplicateStyle,duplicateStyleInput} from './styles.mjs';
import {registerFiles} from './files.mjs';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { loadConfig } from './config.mjs';
import { createSite } from './native-sites.mjs';
import { run } from './engine.mjs';
import { compose, pullComposition } from './compose.mjs';
import { registerCapabilities } from './capabilities.mjs';
import { registerJobs } from './jobs.mjs';
import { registerActions, registerActionResolution } from './actions.mjs';
import { registerMedia } from './media.mjs';
import { registerTreeCreation } from './native-tree.mjs';
export function createServer(){
  const server=new McpServer({name:'cargo-local-authoring',version:'0.1.0'});
  registerCapabilities(server);
  registerHandoff(server,loadConfig);
  registerJobs(server,loadConfig);
  registerActions(server);
  registerActionResolution(server);
  registerTreeCreation(server,loadConfig);
  registerMedia(server,loadConfig);
  registerFiles(server,loadConfig);
  registerFonts(server,loadConfig);
  for(const [name,inputSchema,operation,description] of [
    ['cargo_create_style',createStyleInput,createStyle,'Create a native custom text style'],
    ['cargo_duplicate_style',duplicateStyleInput,duplicateStyle,'Duplicate an observed native text style']
  ])server.registerTool(name,{
    description:description+' with a stable request key and captured native selector. Preserves unrelated styles and CSS, verifies independent readback and reuses the same style on repeat.',
    inputSchema,
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}
  },async input=>{try{const result=await operation(await loadConfig(),input);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
  for(const mode of ['plan','reconcile','pull'])server.registerTool(`cargo_${mode}`,{
    description:mode==='pull'?'Export a new local manifest adopting remote-only text/column/known-image-alt changes without modifying the editor or source manifest. Unknown media and conflicts remain unresolved.':mode==='plan'?'Read managed fields and compute a three-way plan without editing the draft. Returns a compact summary and local report path.':'Execute a whole manifest locally with save/reload verification and resumable checkpoints. Draft-only configured workflows. No agent required between actions.',
    inputSchema:z.object({manifest:z.string().min(1).max(500)}),
    annotations:{readOnlyHint:mode!=='reconcile',destructiveHint:mode==='reconcile',idempotentHint:true,openWorldHint:true}
  },async({manifest})=>{
    try{const result=await run(await loadConfig(),manifest,mode);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}
    catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}
  });
  server.registerTool('cargo_create_site',{description:'Create one native Cargo blank-template draft using the authenticated dedicated profile. Reuse a stable request key to prevent duplicate sites. Never publishes or purchases.',inputSchema:z.object({requestKey:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)}),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}},async({requestKey})=>{try{const result=await createSite(await loadConfig(),requestKey);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
  server.registerTool('cargo_duplicate_site',{description:'Duplicate an observed private Cargo site through its native dashboard menu. Stable request key and captured identity prevent duplicate copies; no publishing or purchases.',inputSchema:z.object({requestKey:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),sourceSiteId:z.string().regex(/^\d+$/)}).strict(),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true}},async({requestKey,sourceSiteId})=>{try{const result=await createSite(await loadConfig(),requestKey,{sourceSiteId});return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
  server.registerTool('cargo_compose',{description:'Create managed native draft pages with one two-column layout each from a local composition manifest; explicit mediaSlots, richSlots, gallerySlots and typed widgetSlots reserve columns for separately managed content. Stable page keys, checkpoints, reload verification and three-way text conflicts. Initial titles and managed text only; reserved media is imported separately. No publishing or arbitrary HTML.',inputSchema:z.object({manifest:z.string().min(1).max(500)}),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:true}},async({manifest})=>{try{const result=await compose(await loadConfig(),manifest);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
  server.registerTool('cargo_compose_pull',{description:'Export a new local composition manifest adopting remote-only native text edits, without modifying Cargo or advancing baselines. Conflicts stay unresolved.',inputSchema:z.object({manifest:z.string().min(1).max(500)}),annotations:{readOnlyHint:true,idempotentHint:true,openWorldHint:true}},async({manifest})=>{try{const result=await pullComposition(await loadConfig(),manifest);return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}});
  server.registerTool('cargo_status',{description:'Configuration readiness only; no browser or draft changes.',inputSchema:z.object({}),annotations:{readOnlyHint:true}},async()=>{
    try{const c=await loadConfig();return {content:[{type:'text',text:JSON.stringify({mode:c.mode,siteId:c.siteId,nativeSiteCreation:c.mode==='cargo',nativeTextReconciliation:c.mode==='cargo'&&!!c.nativeTarget,nativeStructureAuthoring:c.mode==='cargo'&&!!c.nativeTarget,calibrated:c.calibrated,profile:c.profile,reportDirectory:'.local/reports',nativeStatus:c.mode==='cargo'?'Private site/page/Set creation, media import, typed editor actions and durable workflows available; query cargo_capabilities for verified scopes and remaining limitations':'Fixture only; not native Cargo'})}]};}
    catch(error){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:error.message.slice(0,300)})}],isError:true};}
  });
  return server;
}
void serveStdio(createServer);
