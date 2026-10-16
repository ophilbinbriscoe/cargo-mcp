import {readFile} from 'node:fs/promises';
import {z} from 'zod';
import {confined} from './model.mjs';
import {createSite} from './native-sites.mjs';
import {createPage,createSet,duplicatePage,createPageInput,duplicatePageInput} from './native-tree.mjs';
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine(v=>!['__proto__','constructor','prototype'].includes(v));
const site=z.object({requestKey:key}).strict();
const schemas={
 'create-site':site,
 'duplicate-site':site.extend({sourceSiteId:z.string().regex(/^\d+$/)}),
 'create-page':createPageInput,
 'create-set':createPageInput,
 'duplicate-page':duplicatePageInput
};
export const creationOperations=Object.keys(schemas);
export async function loadCreation(config,file,operation){
 const bytes=await readFile(await confined(config.workspaceRoot,file));
 if(bytes.length>10000)throw new Error('Creation manifest exceeds 10KB');
 return z.object({version:z.literal(1),siteId:key,request:schemas[operation]}).strict().parse(JSON.parse(bytes));
}
export async function executeCreation(config,file,operation,control){
 const {request}=await loadCreation(config,file,operation);
 await control?.checkpoint({phase:'creation'});
 if(operation==='create-site'||operation==='duplicate-site')return createSite(config,request.requestKey,{sourceSiteId:request.sourceSiteId});
 return {'create-page':createPage,'create-set':createSet,'duplicate-page':duplicatePage}[operation](config,request);
}
