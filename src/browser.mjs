import { chromium } from 'playwright';
import { normalized } from './model.mjs';
const render = (template, vars) => template.replace(/\{\{([a-zA-Z]+)\}\}/g, (_, key) => {
  if (!(key in vars)) throw new Error(`Unbound workflow variable: ${key}`);
  return String(vars[key]);
});
export class UIAdapter {
  constructor(config) { this.config = config; this.actions = 0; }
  async open({login=false,inspect=false}={}) {
    if (!login && !inspect && this.config.mode === 'cargo' && !this.config.calibrated) throw new Error('Cargo bindings are not calibrated. Complete docs/CALIBRATION.md before native authoring.');
    this.context = await chromium.launchPersistentContext(this.config.profileDir, {headless:login ? false : this.config.headless, viewport:{width:1440,height:1000}, deviceScaleFactor:1});
    this.page = this.context.pages()[0] || await this.context.newPage();
    this.page.setDefaultTimeout(this.config.timeoutMs);
    // Prevent workflows from navigating outside the explicitly configured editor origin.
    await this.context.route('**/*', async route => {
      const req = route.request();
      if (!login && req.isNavigationRequest() && req.frame() === this.page.mainFrame() && new URL(req.url()).origin !== new URL(this.config.baseUrl).origin) return route.abort();
      return route.continue();
    });
  }
  async close() { await this.context?.close(); }
  async go(id) {
    const url = new URL(render(this.config.pagePath,{pageId:id}),this.config.baseUrl);
    if (url.origin !== new URL(this.config.baseUrl).origin) throw new Error('Cross-origin page navigation refused');
    await this.page.goto(url.href, {waitUntil:'domcontentloaded'});
    await this.ready();
  }
  async ready() { await this.page.locator(this.config.bindings.ready).waitFor({state:'visible'}); }
  async exists() {
    const b=this.config.bindings;
    const present=await this.page.locator(b.pagePresent).count(), missing=await this.page.locator(b.pageMissing).count();
    if (present === 1 && missing === 0) return true;
    if (missing === 1 && present === 0) return false;
    throw new Error('Editor state is unknown; refusing to infer page absence');
  }
  vars(pageId, field) { return {pageId,fieldId:field?.id ?? '',type:field?.type ?? '',value:field ? (typeof field.value === 'string' ? field.value : JSON.stringify(field.value)) : '',alt:field?.value?.alt ?? ''}; }
  async steps(steps, vars, uploadPath) {
    for (const step of steps) {
      const locator=this.page.locator(render(step.selector,vars));
      await locator.waitFor({state:'attached'});
      if (await locator.count() !== 1) throw new Error('Workflow locator must match exactly one element');
      this.actions++;
      if (step.action === 'click') await locator.click();
      else if (step.action === 'fill') await locator.fill(render(step.value ?? '{{value}}',vars));
      else if (step.action === 'select') await locator.selectOption(render(step.value ?? '{{value}}',vars));
      else if (step.action === 'upload') { if (!uploadPath) throw new Error('No asset path supplied'); await locator.setInputFiles(uploadPath); }
      else await locator.waitFor({state:'visible'});
    }
  }
  async create(pageId) { await this.steps(this.config.bindings.createPage,this.vars(pageId)); await this.steps(this.config.bindings.save,this.vars(pageId)); }
  async read(page) {
    await this.go(page.id);
    if (!await this.exists()) return null;
    const inventory = this.config.bindings.fieldInventory;
    const ids = await this.page.locator(inventory.selector).evaluateAll((els,attr)=>els.map(el=>el.getAttribute(attr)),inventory.idAttribute);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error('Field inventory must have unique stable identifiers');
    const fields={};
    for (const field of page.fields) {
      if (!ids.includes(field.id)) continue;
      const reader=this.config.bindings.fields[field.type]?.read;
      if (!reader) throw new Error(`Unsupported field type: ${field.type}`);
      const locator=this.page.locator(render(reader.selector,this.vars(page.id,field)));
      await locator.waitFor({state:'attached'});
      if (await locator.count() !== 1) throw new Error('Managed field exists but read binding failed');
      let value = reader.format === 'value' ? await locator.inputValue() : await locator.textContent();
      if (reader.format === 'json') value=JSON.parse(value);
      fields[field.id]=normalized(field.type,value);
    }
    return fields;
  }
  async write(pageId,field) {
    const binding=this.config.bindings.fields[field.type];
    await this.steps(binding.write,this.vars(pageId,field),field.uploadPath);
    await this.steps(this.config.bindings.save,this.vars(pageId,field));
  }
  async screenshot(file) { await this.page.screenshot({path:file,fullPage:true}); }
}
