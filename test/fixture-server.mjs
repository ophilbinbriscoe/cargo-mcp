import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomic, jsonRead } from '../src/storage.mjs';
const html = `<!doctype html><meta charset="utf-8"><title>Fixture editor — NOT Cargo</title>
<style>body{max-width:900px;margin:40px auto;font:18px system-ui}label{display:block;margin:12px}textarea{width:90%;height:60px}button{padding:10px}pre{white-space:pre-wrap}</style>
<h1>Persistent test editor — NOT Cargo</h1><main id="editor-ready"></main>
<script>
const initial=__DATA__, id=__ID__; let draft=initial;
const root=document.querySelector('main');
function draw(){root.replaceChildren();
 const marker=document.createElement('p');marker.id=draft?'page-present':'page-missing';marker.textContent=draft?'Draft '+id:'Missing page '+id;root.append(marker);
 if(!draft){const btn=document.createElement('button');btn.id='create-page';btn.textContent='Create draft page';btn.onclick=()=>{setTimeout(()=>{draft={fields:{},unmanaged:'Preserve this unrelated client content'};draw()},40)};root.append(btn);return;}
 const outside=document.createElement('p');outside.id='unmanaged';outside.textContent=draft.unmanaged;root.append(outside);
 for(const [key,field] of Object.entries(draft.fields)){const row=document.createElement('section');row.dataset.fieldId=key;const value=document.createElement('pre');value.dataset.value=key;value.textContent=field.type==='text'?field.value:JSON.stringify(field.value);row.append(value);root.append(row);}
 const form=document.createElement('div');form.innerHTML='<label>Field ID <input id="field-id"></label><label>Type <select id="field-type"><option>text</option><option>columns</option><option>image</option></select></label><label>Value <textarea id="field-value"></textarea></label><label>Image <input type="file" id="field-file"></label><label>Alt <input id="field-alt"></label><button id="apply-field">Apply field</button><button id="save">Save draft</button><p id="save-status">Ready</p>';root.append(form);
 document.querySelector('#apply-field').onclick=async()=>{document.querySelector('#save').disabled=true;const fieldId=document.querySelector('#field-id').value,type=document.querySelector('#field-type').value;let value=document.querySelector('#field-value').value;
 if(type==='columns')value=JSON.parse(value);
 if(type==='image'){const file=document.querySelector('#field-file').files[0];const bytes=await file.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes);value={sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),alt:document.querySelector('#field-alt').value};}
 draft.fields[fieldId]={type,value};draw();};
 document.querySelector('#save').onclick=async()=>{const response=await fetch(location.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(draft)});if(!response.ok)throw new Error('Save failed');document.querySelector('#save-status').textContent='Saved';document.querySelector('#save-status').dataset.saved='true';};
}
draw();
</script>`;
export async function startFixture({directory,port=0}={}) {
  directory??=fileURLToPath(new URL('../.local/fixture/',import.meta.url));
  const stateFile=path.join(directory,'editor.json');
  const server=http.createServer(async(req,res)=>{
    try{
      const id=decodeURIComponent(new URL(req.url,'http://localhost').pathname.split('/')[2]||'demo');
      if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)){res.writeHead(400).end();return;}
      const state=await jsonRead(stateFile,{});
      if(req.method==='POST'){
        let body='';for await(const chunk of req){body+=chunk;if(body.length>2_000_000)throw new Error('Too large');}
        state[id]=JSON.parse(body);await atomic(stateFile,state);res.writeHead(200,{'content-type':'application/json'}).end('{}');
      }else{
        res.writeHead(200,{'content-type':'text/html'}).end(html.replace('__DATA__',JSON.stringify(state[id]??null).replaceAll('<','\\u003c')).replace('__ID__',JSON.stringify(id)));
      }
    }catch{res.writeHead(500).end('Fixture error');}
  });
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  return {url:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise(resolve=>server.close(resolve)),stateFile};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const fixture=await startFixture({port:54189});console.log(`Fixture only: ${fixture.url}/editor/home`);}
