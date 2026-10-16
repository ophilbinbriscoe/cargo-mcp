import {CargoComposer} from './compose.mjs';
import {nativeFileURL} from './files.mjs';
const mime={'.pdf':'application/pdf','.mp4':'video/mp4','.mp3':'audio/mpeg','.woff':'font/woff','.woff2':'font/woff2','.otf':'font/otf','.ttf':'font/ttf','.txt':'text/plain','.zip':'application/zip'};
export class NativeFiles extends CargoComposer{
 panel(){return this.page.locator('.uiWindow.files[window-name="library"] [collection="files"]');}
 async library(){await this.go(this.homeId);await this.page.locator('button[tooltip="Images & Files"]').click();await this.page.locator('.uiWindow[window-name="media"] button.files-button').click();await this.panel().waitFor({state:'visible'});}
 row(name){return this.panel().locator('.file').filter({has:this.page.locator('.name').filter({hasText:new RegExp('^'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')})});}
 async media(){await this.go(this.homeId);await this.page.locator('button[tooltip="Images & Files"]').click();const panel=this.page.locator('.uiWindow[window-name="media"]');await panel.locator('.image-picker').waitFor();return panel;}
 videoLink(name,panel=this.page.locator('.uiWindow[window-name="media"]')){return panel.locator(`a.open-new-window[href$=${JSON.stringify('/'+name)}]`);}
 async videoURL(name){const link=this.videoLink(name);await link.waitFor({state:'attached',timeout:45000});if(await link.count()!==1)throw new Error('Native video filename is ambiguous');const url=nativeFileURL(await link.getAttribute('href')),id=await link.locator('..').locator('..').locator('.thumb-image').getAttribute('data-hash');if(!/^[A-Z][0-9]+$/.test(id??'')||!new URL(url).pathname.includes('/'+id+'/')||decodeURIComponent(new URL(url).pathname.split('/').at(-1))!==name)throw new Error('Native video URL/identity does not match its library entry');return url;}
 async assertNew(name){if(name.toLowerCase().endsWith('.mp4')){const panel=await this.media();if(await this.videoLink(name,panel).count())throw new Error('Video filename already exists without a captured identity; inspect before reusing');return;}await this.library();if(await this.row(name).count())throw new Error('File filename already exists without a captured identity; inspect before reusing');}
 async fileURL(name){
  const row=this.row(name);await row.waitFor({state:'visible'});if(await row.count()!==1)throw new Error('Native file filename is ambiguous');
  // Capture only this explicit UI command, without reading or replacing the OS
  // clipboard. Restore the browser API immediately afterward, even on failure.
  await this.page.evaluate(()=>{if(window.__cargoMcpCopyCapture)throw new Error('Clipboard capture already active');const original=navigator.clipboard.writeText;window.__cargoMcpCopyCapture={original,value:null};navigator.clipboard.writeText=async value=>{window.__cargoMcpCopyCapture.value=value;};});
  try{await row.getByRole('button',{name:'Copy URL',exact:true}).click();await this.page.waitForFunction(()=>typeof window.__cargoMcpCopyCapture?.value==='string');const url=nativeFileURL(await this.page.evaluate(()=>window.__cargoMcpCopyCapture.value));if(decodeURIComponent(new URL(url).pathname.split('/').at(-1))!==name)throw new Error('Native file URL does not match requested filename');return url;}
  finally{await this.page.evaluate(()=>{const capture=window.__cargoMcpCopyCapture;if(capture){navigator.clipboard.writeText=capture.original;delete window.__cargoMcpCopyCapture;}});}
 }
 async upload({name,bytes},capture,submitting){
  await this.assertNew(name);await this.go(this.homeId);await this.page.locator('button[tooltip="Images & Files"]').click();const input=this.page.locator('.uiWindow[window-name="media"] input#file');await input.waitFor({state:'attached'});
  const extension=name.slice(name.lastIndexOf('.')).toLowerCase();if(!mime[extension])throw new Error('Unsupported native file MIME type');await submitting();this.actions++;await input.setInputFiles({name,mimeType:mime[extension],buffer:bytes});
  // MP4 is a native media upload: Cargo keeps Images open and creates an AVIF thumbnail with a different hash. Capture the original-video link, never the thumbnail identity.
  if(extension==='.mp4'){await capture(await this.videoURL(name));return;}
  // Cargo opens Files automatically for ordinary non-media uploads.
  await this.panel().waitFor({state:'visible',timeout:45000});await this.row(name).waitFor({state:'visible',timeout:45000});await capture(await this.fileURL(name));
 }
 async verify(name,url){const previous=this.page,probe=await this.context.newPage();probe.setDefaultTimeout(15000);try{this.page=probe;if(name.toLowerCase().endsWith('.mp4'))await this.media();else await this.library();if(await (name.toLowerCase().endsWith('.mp4')?this.videoURL(name):this.fileURL(name))!==url)throw new Error('Native file identity did not persist after reload');}finally{this.page=previous;await probe.close();}}
}
