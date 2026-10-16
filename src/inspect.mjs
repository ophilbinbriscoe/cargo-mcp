import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { lock, atomic } from './storage.mjs';
import { UIAdapter } from './browser.mjs';
// Read-only, bounded observations. No cookies, storage, network headers, input
// values, script bodies, arbitrary HTML, or password content are collected.
export async function inspect(config) {
 const release=await lock(config.profileDir), adapter=new UIAdapter(config), id=randomUUID();
 const file=path.join(config.localRoot,'inspection',`${id}.json`);
 try{
  await adapter.open({inspect:true});await adapter.page.goto(config.baseUrl,{waitUntil:'domcontentloaded'});
  const observations=[];
  for(const frame of adapter.page.frames().slice(0,4)){
   const info=await frame.evaluate(()=>({title:document.title,location:location.origin+location.pathname,elements:[...document.querySelectorAll('button,a,input,textarea,select,[contenteditable],[role]')].slice(0,1500).map(el=>({tag:el.tagName.toLowerCase(),role:el.getAttribute('role'),id:el.id||undefined,name:el.getAttribute('name'),type:el.getAttribute('type'),label:el.getAttribute('aria-label'),text:/^(INPUT|TEXTAREA)$/.test(el.tagName)?undefined:el.textContent?.trim().slice(0,300)}))}));
   observations.push(info);
  }
  await atomic(file,{captured:new Date().toISOString(),mode:config.mode,nativeAuthoringValidated:false,observations});
  const screenshot=file.replace('.json','.png');await adapter.screenshot(screenshot);
  return {status:'observed',frames:observations.length,elements:observations.reduce((n,o)=>n+o.elements.length,0),report:path.relative(config.localRoot,file),screenshot:path.relative(config.localRoot,screenshot),nativeAuthoringValidated:false};
 }finally{try{await adapter.close();}finally{await release();}}
}
