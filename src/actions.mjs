import {actionComparable} from './html-source.mjs';
import {operationFailure} from './remote.mjs';
import {resolveManagedFile} from './files.mjs';
import {resolveManagedStyle} from './styles.mjs';
import {resolveManagedFont} from './fonts.mjs';
import {galleryContracts} from './native-galleries.mjs';
import {slideshowContracts} from './native-slideshow.mjs';
import {fontActionContracts} from './native-fonts.mjs';
import {pageBehaviorContracts,pageBehaviorIdentity} from './native-page-behavior.mjs';
import {videoContracts,videoAssetId} from './native-video.mjs';
import {widgetContracts} from './native-widgets.mjs';
import {richTextContracts} from './native-rich-text.mjs';
import { z } from 'zod';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadConfig } from './config.mjs';
import { atomic, jsonRead, lock } from './storage.mjs';
import { confined, equal, hash, decide } from './model.mjs';
import { resolveManagedPage, resolveManagedAsset, validateManagedKey } from './managed-pages.mjs';
import { treeContracts } from './native-tree.mjs';
import {mediaActionContracts} from './native-media-actions.mjs';
import {columnContracts} from './native-columns.mjs';
import { settingContracts } from './setting-contracts.mjs';
import { NativeActions } from './native-actions.mjs';
const pageId=z.string().regex(/^[A-Z][0-9]+$/), empty=z.object({}).strict();
const page=z.object({pageId}).strict(),layout=page.extend({scope:z.enum(['local','default']).default('local')});
const short=z.string().max(500),number=z.number().finite();
const partial=shape=>z.object(shape).strict().partial().refine(v=>Object.keys(v).length>0,'At least one property required');
export const actionContracts={
 ...slideshowContracts,
 ...fontActionContracts,
 ...pageBehaviorContracts,
 ...widgetContracts,
 ...videoContracts,
 ...richTextContracts,
 ...mediaActionContracts,
 ...columnContracts,
 ...galleryContracts,
 ...settingContracts,
 ...treeContracts,
 'assets.list':{target:page,readOnly:true},
 'assets.original':{target:page.extend({assetId:pageId}),readOnly:true},'assets.copy_url':{target:page.extend({assetId:pageId}),readOnly:true},
 'styles.list':{target:empty,readOnly:true},
 'mobile.preview':{target:page.extend({viewport:z.enum(['desktop','mobile'])}),readOnly:true},
 'publishing.preview':{target:page,readOnly:true},
 'sites.list':{target:empty,readOnly:true},'sites.open':{target:empty,readOnly:true},'sites.copy_link':{target:empty,readOnly:true},'account.identity':{target:empty,readOnly:true},'publishing.status':{target:empty,readOnly:true},
 'pages.open':{target:page,readOnly:true},'pages.direct_link':{target:page,readOnly:true},'pages.settings':{target:page,readOnly:true},
 'pages.rename':{target:page,value:z.string().trim().min(1).max(200).refine(v=>!/[\r\n]/.test(v))},
 'pages.tags':{target:page,value:z.array(z.string().trim().min(1).max(100).refine(v=>!v.includes(','))).max(100)},
 'pages.hide':{target:page,value:z.boolean()},'pages.index_visibility':{target:page,value:z.boolean()},
 'layout.read':{target:layout,readOnly:true},
 'layout.border':{target:layout,value:partial({width:number.min(0).max(100),radius:number.min(0).max(100)})},
 'layout.shadow':{target:layout,value:partial({offset:number.min(-100).max(100),blur:number.min(0).max(100),spread:number.min(-100).max(100),inset:z.boolean()})},
 'layout.width':{target:layout,value:partial({width:number.min(1).max(100),position:z.enum(['flex-start','center','flex-end'])})},
 'layout.padding':{target:layout,value:partial({padding:number.min(0).max(100)})},
 'layout.inset':{target:layout,value:partial({inset:number.min(0).max(100)})},
 'layout.alignment':{target:layout,value:partial({alignment:z.enum(['left','center','right'])})},
 'layout.height':{target:layout,value:partial({fullHeight:z.boolean(),vertical:z.enum(['flex-start','center','flex-end'])})},
 'commerce.units':{target:empty,value:partial({units:z.enum(['imperial','metric'])})},
 'commerce.currency':{target:empty,value:partial({currency:z.string().regex(/^[a-zA-Z]{3}$/)})},
 'commerce.information':{target:empty,value:partial({name:short,email:z.email(),phone:short,country:z.string().length(2),address:short,address2:short,city:short,region:short,postalCode:short})},
 'commerce.tax_identifiers':{target:empty,value:partial({eori:short,vat:short,ioss:short,arn:short,ein:short})},
 'cart.appearance':{target:empty,value:partial({theme:z.enum(['light','dark','auto'])})},
 'code.read':{target:z.object({scope:z.enum(['page','site']).default('page'),pageId:pageId.optional(),language:z.enum(['html','css']).default('html')}).strict().refine(t=>t.scope==='site'||!!t.pageId,'Page code requires pageId'),readOnly:true},
 'code.page_html':{target:page,value:z.string().max(100000)},'code.page_css':{target:page,value:z.string().max(100000)},
 'code.site_html':{target:empty,value:z.string().max(100000)},'code.site_css':{target:empty,value:z.string().max(100000)}
};
const row=z.object({key:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),action:z.string(),target:z.record(z.string(),z.unknown()).default({}),value:z.unknown().optional(),expected:z.unknown().optional()}).strict();
const schema=z.object({version:z.literal(1),siteId:z.string(),actions:z.array(row).min(1).max(100)}).strict();
function legacyActionIdentity(op){
 if(['pages.homepage','sets.homepage'].includes(op.action))return hash(pageBehaviorIdentity(op));
 const target=op.action.startsWith('layout.')&&op.target.scope==='default'?{scope:'default'}:op.target;
 return hash({action:['links.external','links.email','links.remove','links.page'].includes(op.action)?'text.link':op.action==='galleries.mode'?'galleries.type':op.action==='columns.reset_widths'?'columns.widths':op.action==='seo.title'?'sites.rename':['pages.move','pages.reorder','sets.nest'].includes(op.action)?'tree.position':op.action,target});
}
const rawLegacyIdentities=op=>[...(['galleries.mode','galleries.type'].includes(op.action)?['galleries.mode','galleries.type'].map(action=>hash({action,target:op.target})):[]),...(['columns.widths','columns.reset_widths'].includes(op.action)?['columns.widths','columns.reset_widths'].map(action=>hash({action,target:op.target})):[]),...(op.aliasTargets??[]).flatMap(target=>[actionIdentity({...op,target}),hash({action:op.action,target})]),...(['links.external','links.email','links.remove','links.page'].includes(op.action)?['links.external','links.email','links.remove','links.page'].map(action=>hash({action,target:op.target})):[]),hash({action:op.action==='seo.title'?'sites.rename':op.action,target:op.target}),...(['pages.move','pages.reorder','sets.nest'].includes(op.action)?['pages.move','pages.reorder','sets.nest'].map(action=>hash({action,target:op.target})):[])];
// Target identity must not depend on property insertion order after managed
// references resolve. Migrate historical permutations before any mutation;
// conflicting old baselines remain an explicit conflict, never a new baseline.
export function actionIdentity(op){return legacyActionIdentity({...op,target:Object.fromEntries(Object.entries(op.target).sort(([a],[b])=>a.localeCompare(b)))});}
function targetOrders(target){
 const entries=Object.entries(target);if(entries.length>4)throw new Error('Action target exceeds legacy identity migration bound');
 const orders=items=>items.length?items.flatMap((item,index)=>orders(items.filter((_,i)=>i!==index)).map(tail=>[item,...tail])):[[]];
 return orders(entries).map(Object.fromEntries);
}
function legacyIdentities(op){
 return [op.target,...(op.aliasTargets??[])].flatMap(target=>targetOrders(target).flatMap(ordered=>{
  const old={...op,target:ordered,aliasTargets:[]};return [actionIdentity(old),legacyActionIdentity(old),...rawLegacyIdentities(old)];
 }));
}
function parseActionValue(op,schema,value){if(op.action==='video.insert'&&value?.fileKey!==undefined){validateManagedKey(value.fileKey);if(value.assetId!==undefined)throw new Error('Specify assetId or fileKey, not both');const raw={...value,assetId:'A0'};delete raw.fileKey;const result=schema.parse(raw);delete result.assetId;result.fileKey=value.fileKey;return result;}if(op.action==='text.style_apply'&&value?.styleKey!==undefined){validateManagedKey(value.styleKey);if(value.style!==undefined)throw new Error('Specify style or styleKey, not both');const raw={...value,style:'bodycopy'};delete raw.styleKey;const result=schema.parse(raw);delete result.style;result.styleKey=value.styleKey;return result;}if(op.action==='fonts.select'&&value?.fontKey!==undefined){validateManagedKey(value.fontKey);if(value.fontId!==undefined)throw new Error('Specify fontId or fontKey, not both');const raw={...value,fontId:'font-000000000000000000000000'};delete raw.fontKey;const result=schema.parse(raw);delete result.fontId;result.fontKey=value.fontKey;return result;}if(op.action.startsWith('galleries.')&&value?.assetKeys!==undefined){if(!Array.isArray(value.assetKeys)||value.assetKeys.length>100)throw new Error('Gallery assetKeys must be a bounded array');value.assetKeys.forEach(validateManagedKey);if(new Set(value.assetKeys).size!==value.assetKeys.length||value.assetIds!==undefined)throw new Error('Use unique assetKeys or assetIds, not both');const raw={...value,assetIds:value.assetKeys.map((_,i)=>'A'+i)};delete raw.assetKeys;const result=schema.parse(raw);delete result.assetIds;result.assetKeys=value.assetKeys;return result;}if(op.action==='images.replace'&&value?.assetKey!==undefined){validateManagedKey(value.assetKey);if(value.assetId!==undefined)throw new Error('Specify assetId or assetKey, not both');const raw={...value,assetId:'A0'};delete raw.assetKey;const result=schema.parse(raw);delete result.assetId;result.assetKey=value.assetKey;return result;}return schema.parse(value);}
const normalizedProperties=value=>Object.keys(value??{}).map(k=>k==='fileKey'?'assetId':k==='styleKey'?'style':k==='fontKey'?'fontId':k==='assetKey'?'assetId':k==='assetKeys'?'assetIds':k).sort();
const propertyKeys=op=>Object.keys(op.value&&typeof op.value==='object'&&!Array.isArray(op.value)?op.value:{}).sort();
function entryFor(state,op){const id=actionIdentity(op),candidates=[...new Set([id,...legacyIdentities(op)])].filter(k=>Object.hasOwn(state.fields,k));if(candidates.length>1&&candidates.some(k=>!equal(state.fields[k],state.fields[candidates[0]])))throw new Error('Conflicting legacy alias baselines; inspect local state before adoption');if(candidates.length){state.fields[id]=state.fields[candidates[0]];for(const old of candidates)if(old!==id)delete state.fields[old];}return state.fields[id]||{};}
function checkProperties(entry,op){if(entry.properties&&!equal(entry.properties,propertyKeys(op)))throw new Error('Managed property set changed; use the same fields to preserve the baseline');}
export function parseActions(input){const manifest=schema.parse(input),identities=new Set(),keys=new Set();for(const op of manifest.actions){const contract=actionContracts[op.action];if(!contract)throw new Error(`Unsupported action ${op.action}; catalog entries do not enable execution`);const refs={};const raw={...op.target};const styleField=contract.target.shape?.styleId?'styleId':contract.target.shape?.style?'style':null;const referenceFields=[['pageKey','pageId'],['assetKey','assetId'],...(styleField?[['styleKey',styleField]]:[])];for(const [key,id]of referenceFields)if(raw[key]!==undefined){validateManagedKey(raw[key]);if(raw[id]!==undefined)throw new Error(`Specify ${id} or ${key}, not both`);refs[key]=raw[key];delete raw[key];raw[id]=key==='styleKey'?'bodycopy':'A0';}op.target=contract.target.parse(raw);for(const [key,id]of referenceFields)if(refs[key]!==undefined){delete op.target[id];op.target[key]=refs[key];}if(contract.readOnly){if(Object.hasOwn(op,'value')||Object.hasOwn(op,'expected'))throw new Error('Read actions cannot include value/expected');}else{op.value=parseActionValue(op,contract.value,op.value);if(Object.hasOwn(op,'expected'))op.expected=parseActionValue(op,contract.expected??contract.value,op.expected);if(op.expected&&typeof op.value==='object'&&!Array.isArray(op.value)&&!equal(normalizedProperties(op.expected),normalizedProperties(op.value)))throw new Error('Expected and desired property sets must match');}const identity=actionIdentity(op);if(keys.has(op.key)||identities.has(identity))throw new Error('Duplicate action key or target');keys.add(op.key);identities.add(identity);}return manifest;}
export async function loadActions(config,file){const bytes=await readFile(await confined(config.workspaceRoot,file));if(bytes.length>2_000_000)throw new Error('Action manifest exceeds 2 MB');return parseActions(JSON.parse(bytes));}
export async function runActions(config,file,{driver=new NativeActions(config),mode='apply',control,reason}={}){
 const manifest=await loadActions(config,file),requestedValues=new Map(manifest.actions.map(op=>[op.key,{value:structuredClone(op.value),expected:structuredClone(op.expected)}])),requestedTargets=new Map(manifest.actions.map(op=>[op.key,structuredClone(op.target)]));if(config.mode!=='cargo'||!config.nativeTarget||manifest.siteId!==config.siteId)throw new Error('Actions require matching Cargo native target');if(!['apply','plan','pull','resolve'].includes(mode))throw new Error('Unknown action mode');if(mode==='resolve'&&(typeof reason!=='string'||!reason.trim()||reason.length>2000))throw new Error('Resolution requires a nonempty review reason (at most 2000 characters)');
 const release=await lock(config.profileDir),runId=randomUUID(),reportFile=path.join(config.localRoot,'reports',`${runId}.actions.json`);
 const result={status:'ok',operation:`actions-${mode}`,...(mode==='resolve'?{resolved:0}:{}),read:0,planned:0,updated:0,unchanged:0,preserved:0,conflicts:0,recovered:0},report={runId,actions:[]};
 try{await control?.checkpoint({phase:'opening'});await driver.open();const resolved=new Set();for(const op of manifest.actions){if(op.target.pageKey){op.target.pageId=await resolveManagedPage(config,driver.site.id,op.target.pageKey);delete op.target.pageKey;}if(op.target.styleKey){const field=actionContracts[op.action].target.shape?.styleId?'styleId':'style';op.target[field]=await resolveManagedStyle(config,driver.site.id,op.target.styleKey);delete op.target.styleKey;}if(op.target.assetKey){op.target.assetId=await resolveManagedAsset(config,driver.site.id,op.target.assetKey,op.target.pageId);delete op.target.assetKey;}if(op.action==='video.insert')for(const key of ['value','expected'])if(op[key]?.fileKey)op[key]={assetId:videoAssetId(await resolveManagedFile(config,driver.site.id,op[key].fileKey))};if(op.action==='text.style_apply')for(const key of ['value','expected'])if(op[key]?.styleKey)op[key]={style:await resolveManagedStyle(config,driver.site.id,op[key].styleKey)};if(op.action==='fonts.select')for(const key of ['value','expected'])if(op[key]?.fontKey)op[key]=await resolveManagedFont(config,driver.site.id,op[key].fontKey).then(font=>({fontId:font.fontId}));if(op.action==='images.replace')for(const key of ['value','expected'])if(op[key]?.assetKey){op[key]={assetId:await resolveManagedAsset(config,driver.site.id,op[key].assetKey,op.target.pageId)};}if(op.action.startsWith('galleries.'))for(const key of ['value','expected'])if(op[key]?.assetKeys){const assetIds=[];for(const assetKey of op[key].assetKeys)assetIds.push(await resolveManagedAsset(config,driver.site.id,assetKey,op.target.pageId));const resolved={...op[key],assetIds};delete resolved.assetKeys;op[key]=(key==='expected'?(actionContracts[op.action].expected??actionContracts[op.action].value):actionContracts[op.action].value).parse(resolved);}requestedValues.get(op.key).resolvedValue=structuredClone(op.value);if(driver.normalizeTarget){const normalized=await driver.normalizeTarget(op);op.aliasTargets=normalized.aliases??[];op.target=normalized.target;}const identity=actionIdentity(op);if(resolved.has(identity))throw new Error('Multiple targets resolve to the same native action ownership');resolved.add(identity);}const stateFile=path.join(config.localRoot,'actions',`${hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:driver.site.id,version:1})}.json`),state=await jsonRead(stateFile,{version:1,fields:{}});const save=()=>atomic(stateFile,state);
 const ownershipBefore=JSON.stringify(state.fields);
 for(const candidate of manifest.actions)if(!actionContracts[candidate.action].readOnly)checkProperties(entryFor(state,candidate),candidate);
 if(mode==='apply'&&JSON.stringify(state.fields)!==ownershipBefore)await save();
 for(const op of manifest.actions){await control?.checkpoint({phase:'action',page:op.target.pageId,field:op.action});const contract=actionContracts[op.action],identity=actionIdentity(op),detail={key:op.key,action:op.action,target:op.target};report.actions.push(detail);const same=(a,b)=>equal(actionComparable(op,a),actionComparable(op,b));let remote=await driver.read(op);detail.remote=remote;
 if(contract.readOnly){if(mode==='resolve')throw new Error('Resolution requires a writable action with an interrupted save');result.read++;continue;}
 let entry=entryFor(state,op);
 checkProperties(entry,op);
 if(mode==='resolve'){
  // Explicit reviewed adoption only: never use relaxed source comparison here.
  // A stale review or a known preservation failure must not clear a journal.
  if(!Object.hasOwn(op,'expected'))throw new Error('Resolution requires expected to equal the interrupted desired value');
  if(entry.pending?.integrityFailure)throw new Error('Known preservation failure cannot be resolved by value adoption');
  const repeated=!entry.pending&&entry.resolution&&equal(entry.resolution.expected,op.expected)&&equal(entry.resolution.observed,op.value);
  if(!repeated&&(!entry.pending||!equal(op.expected,entry.pending.desired)))throw new Error('Resolution does not match the interrupted desired value');
  if(!equal(remote,op.value))throw new Error('Reviewed value does not exactly match the current native value');
  const fresh=await driver.read(op);if(!equal(fresh,remote))throw new Error('Native value changed after review readback');
  if(repeated){result.unchanged++;continue;}
  detail.resolution={reason,pending:structuredClone(entry.pending),observed:remote};
  entry.baseline={local:op.value,remote};
  entry.resolution={expected:op.expected,observed:remote,reason,report:path.relative(config.localRoot,reportFile)};
  delete entry.pending;state.fields[identity]=entry;await save();result.resolved++;continue;
 }
 if(entry.pending){if(entry.pending.integrityFailure)throw new Error('Prior native preservation check failed; inspect the saved report and neighboring content before recovery');if(!same(op.value,entry.pending.desired))throw new Error('Interrupted action requires the original desired value');if(same(remote,entry.pending.desired)){if(mode==='apply'){entry.baseline={local:op.value,remote};delete entry.pending;state.fields[identity]=entry;await save();result.recovered++;}}else if(!same(remote,entry.pending.before))throw new Error('Uncertain action conflicts with current native value');}
 const baseline=entry.baseline||(Object.hasOwn(op,'expected')?{local:op.expected,remote:op.expected}:undefined);const decision=decide(actionComparable(op,op.value),actionComparable(op,remote),baseline?{local:actionComparable(op,baseline.local),remote:actionComparable(op,baseline.remote)}:undefined);detail.decision=decision;
 if(decision==='conflict'){result.conflicts++;continue;}
 if(decision==='preserve'){result.preserved++;if(mode==='pull')op.value=remote;continue;}
 if(decision==='equal'){result.unchanged++;if(mode==='apply'){entry.baseline={local:op.value,remote};entry.properties=propertyKeys(op);state.fields[identity]=entry;await save();}continue;}
 if(mode!=='apply'){detail.planned=true;result.planned++;continue;}
 if(contract.createOnly&&remote!==null){detail.message='Creation parameters are immutable once the native component exists; use its settings actions';result.conflicts++;continue;}
 const fresh=await driver.read(op);if(!same(remote,fresh))throw new Error('Native value changed between planning and mutation');
 entry.pending={before:remote,desired:op.value};entry.properties=propertyKeys(op);state.fields[identity]=entry;await save();
 let persisted;try{persisted=await driver.write(op,op.value);}catch(error){if(error.code==='NATIVE_PRESERVATION_FAILED'){entry.pending.integrityFailure={message:error.message,report:path.relative(config.localRoot,reportFile)};await save();}throw error;}if(!same(persisted,op.value))throw new Error('Independent native readback differs from desired value');entry.baseline={local:op.value,remote:persisted};delete entry.pending;await save();result.updated++;
 }
 if(mode==='pull'){const exportFile=path.join(config.localRoot,'reports',`${runId}.actions-manifest.json`);const exported=structuredClone(manifest);for(const op of exported.actions){op.target=requestedTargets.get(op.key);delete op.aliasTargets;const original=requestedValues.get(op.key);if((original.value?.fileKey||original.value?.styleKey||original.value?.fontKey||original.value?.assetKey||original.value?.assetKeys)&&equal(op.value,original.resolvedValue))op.value=original.value;if(original.expected?.fileKey||original.expected?.styleKey||original.expected?.fontKey||original.expected?.assetKey||original.expected?.assetKeys)op.expected=original.expected;}await atomic(exportFile,exported);result.manifest=path.relative(config.localRoot,exportFile);}
 if(result.conflicts)result.status='conflict';
 }catch(error){Object.assign(result,operationFailure(error));report.error=error.message;}finally{result.browserWrites=driver.actions;report.result=result;try{await atomic(reportFile,report);}finally{try{await driver.close();}finally{await release();}}}
 return {...result,report:path.relative(config.localRoot,reportFile)};
}
export function registerActions(server){for(const mode of ['apply','plan','pull'])server.registerTool(`cargo_actions_${mode}`,{description:`${mode} a validated native action manifest in one deterministic browser session. Only implemented contracts execute; missing baselines conflict. Full readback stays in local reports.`,inputSchema:z.object({manifest:z.string().min(1).max(500)}),annotations:{readOnlyHint:mode!=='apply',idempotentHint:true,destructiveHint:mode==='apply',openWorldHint:true}},async({manifest})=>{try{const result=await runActions(await loadConfig(),manifest,{mode});return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(e){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:e.message.slice(0,300)})}],isError:true};}});}

export function registerActionResolution(server){server.registerTool('cargo_actions_resolve',{
 description:'Explicitly adopt a reviewed interrupted save with zero browser writes. Manifest expected must exactly match the pending desired value; value must exactly match two native readbacks. Records the reason and prior journal. Refuses preservation-failure latches and stale reviews. This is not automatic retry or force apply.',
 inputSchema:z.object({manifest:z.string().min(1).max(500),reason:z.string().trim().min(1).max(2000)}),
 annotations:{readOnlyHint:false,idempotentHint:true,destructiveHint:false,openWorldHint:true}
},async({manifest,reason})=>{try{const result=await runActions(await loadConfig(),manifest,{mode:'resolve',reason});return {content:[{type:'text',text:JSON.stringify(result)}],isError:result.status==='blocked'};}catch(e){return {content:[{type:'text',text:JSON.stringify({status:'blocked',message:e.message.slice(0,300)})}],isError:true};}});}
