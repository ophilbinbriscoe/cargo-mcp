import path from 'node:path';
import {hash} from './model.mjs';
import {jsonRead} from './storage.mjs';
export function validateManagedKey(key){if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(key)||['__proto__','prototype','constructor'].includes(key))throw new Error('Invalid managed page key');return key;}
export async function resolveManagedPage(config,nativeSiteId,key){
 validateManagedKey(key);const namespace=hash({profile:config.profile,nativeTarget:config.nativeTarget,siteId:config.siteId,version:1}),treeNamespace=hash({profile:config.profile,siteId:nativeSiteId});
 const [composition,created,duplicates]=await Promise.all([
  jsonRead(path.join(config.localRoot,'compose',`${namespace}.json`)),
  jsonRead(path.join(config.localRoot,'tree',`${treeNamespace}-pages.json`)),
  jsonRead(path.join(config.localRoot,'tree',`${treeNamespace}-duplicates.json`))
 ]);
 const own=(items)=>items&&Object.hasOwn(items,key)?items[key]:undefined,candidates=[];
 const composed=own(composition?.pages);
 if(composed){if(composition.nativeSiteId!==nativeSiteId)throw new Error('Managed page map does not match the verified native site');candidates.push({entry:composed,ready:composed.phase==='ready'});}
 for(const entry of [own(created?.pages),own(duplicates?.requests)])if(entry)candidates.push({entry,ready:entry.status==='verified'&&(!entry.kind||entry.kind==='page')});
 if(!candidates.length||candidates.some(({entry,ready})=>!ready||!/^[A-Z][0-9]+$/.test(entry.id)))throw new Error(`Managed page ${key} is missing or initialization is incomplete`);
 const ids=new Set(candidates.map(({entry})=>entry.id));if(ids.size!==1)throw new Error(`Managed page ${key} is ambiguous across creation interfaces; use an explicit native pageId`);
 return [...ids][0];
}
export async function resolveManagedAsset(config,nativeSiteId,key,pageId){
 validateManagedKey(key);const namespace=hash({profile:config.profile,siteId:nativeSiteId});
 const state=await jsonRead(path.join(config.localRoot,'media',`${namespace}.json`));
 const asset=state?.images&&Object.hasOwn(state.images,key)?state.images[key]:null;
 if(asset?.phase!=='verified'||!/^[A-Z][0-9]+$/.test(asset.nativeId)||asset.target?.pageId!==pageId)throw new Error(`Managed asset ${key} is missing, incomplete or belongs to another page`);
 return asset.nativeId;
}
