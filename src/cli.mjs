import {importFonts} from './fonts.mjs';
import {createStyle,duplicateStyle} from './styles.mjs';
import {importFiles} from './files.mjs';
import { importMedia } from './media.mjs';
import { compose, pullComposition } from './compose.mjs';
import { startJob, jobStatus, cancelJob, resumeJob } from './jobs.mjs';
import { runActions } from './actions.mjs';
import { createPage, createSet, duplicatePage } from './native-tree.mjs';
import { createSite } from './native-sites.mjs';
import { inspect } from './inspect.mjs';
import readline from 'node:readline/promises';
import { loadConfig } from './config.mjs';
import { run } from './engine.mjs';
import { lock } from './storage.mjs';
import { UIAdapter } from './browser.mjs';
const [command,manifest,...extra]=process.argv.slice(2);
try{
 const config=await loadConfig();
 if(command==='login'){
  const release=await lock(config.profileDir);const adapter=new UIAdapter(config);
  try{await adapter.open({login:true});await adapter.page.goto(config.baseUrl);console.log('Dedicated Chromium profile opened. Log in manually; no credentials are read by this script.');const input=readline.createInterface({input:process.stdin,output:process.stdout});await input.question('Press Enter here after signing in to close and save this session. ');input.close();}
  finally{await adapter.close();await release();}
 }else if(command==='job-start'){console.log(JSON.stringify(await startJob(config,{requestKey:manifest,operation:extra[0],manifest:extra[1]}),null,2));
 }else if(['job-status','job-cancel','job-resume'].includes(command)){const fn={'job-status':jobStatus,'job-cancel':cancelJob,'job-resume':resumeJob}[command];console.log(JSON.stringify(await fn(config,manifest),null,2));
 }else if(['actions-apply','actions-plan','actions-pull'].includes(command)){const result=await runActions(config,manifest,{mode:command.slice(8)});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='fonts-import'){const result=await importFonts(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='files-import'){const result=await importFiles(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='media-import'){const result=await importMedia(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='create-style'){const result=await createStyle(config,{requestKey:manifest,name:extra[0]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='duplicate-style'){const result=await duplicateStyle(config,{requestKey:manifest,sourceStyleId:extra[0],name:extra[1]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='create-page'){const result=await createPage(config,{requestKey:manifest,title:extra[0]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
}else if(command==='create-set'){const result=await createSet(config,{requestKey:manifest,title:extra[0]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='duplicate-page'){const result=await duplicatePage(config,{requestKey:manifest,sourceId:extra[0],title:extra[1]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='duplicate-site'){const result=await createSite(config,manifest,{sourceSiteId:extra[0]});console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='create-site'){const result=await createSite(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='compose-pull'){const result=await pullComposition(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='compose'){const result=await compose(config,manifest);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;
 }else if(command==='inspect'){console.log(JSON.stringify(await inspect(config),null,2));
 }else if(['plan','reconcile','pull'].includes(command)&&manifest){const result=await run(config,manifest,command);console.log(JSON.stringify(result,null,2));if(result.status!=='ok')process.exitCode=1;}
 else throw new Error('Usage: npm run cli -- plan|reconcile|pull <manifest>; npm run cli -- inspect; npm run login. Set CARGO_MCP_CONFIG to a config path relative to cargo-mcp.');
}catch(error){console.error(error.message);process.exitCode=1;}
