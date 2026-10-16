import {observeReadiness} from './remote.mjs';
import path from 'node:path';
import { CargoDashboard } from './native-sites.mjs';
import { jsonRead } from './storage.mjs';
import { equal, normalized } from './model.mjs';

// Narrow, observed Cargo adapter: existing native two-column plain-text fields.
// Slot ownership is explicit; unsupported/nested rich content fails closed.
export class CargoTextAdapter extends CargoDashboard {
  async open() {
    await super.open(); await this.dashboard();
    const account = await this.account();
    const registry = await jsonRead(path.join(this.config.localRoot, 'native', `${this.config.profile}-sites.json`));
    if (!registry || registry.account !== account) throw new Error('Native text target account does not match the verified creation registry');
    const record = Object.hasOwn(registry.requests, this.config.nativeTarget) ? registry.requests[this.config.nativeTarget] : null;
    if (record?.status !== 'verified') throw new Error('Native text target must be a verified created site request key');
    const matches = (await this.inventory({targetId:record.site.id})).filter(site => site.id === record.site.id);
    if (matches.length !== 1 || !matches[0].private) throw new Error('Native text target must be the uniquely verified private draft site');
    this.site = matches[0];
  }
  validatePage(page) {
    if (!/^[A-Z][0-9]+$/.test(page.id)) throw new Error('Native page IDs must be observed Cargo page IDs, for example A1234567890');
    for (const field of page.fields) {
      if (field.type !== 'text' || !['left', 'right'].includes(field.id)) throw new Error('Native adapter supports only plain-text left/right fields in one existing two-column component');
    }
  }
  url(id) { return `https://${this.site.slug}.cargo.site/edit/${id}`; }
  async go(id, target = this.page) {
    for (let attempt = 0; attempt < 2; attempt++) {
      await observeReadiness(() => target.goto(this.url(id), { waitUntil: 'domcontentloaded' }), 'Cargo editor navigation is still pending');
      if (new URL(target.url()).origin !== `https://${this.site.slug}.cargo.site` || new URL(target.url()).pathname !== `/edit/${id}`) throw new Error('Cargo redirected to a different page; refusing target substitution');
      try {
        await target.locator('iframe#client-frame').waitFor({ state: 'visible', timeout: 30000 });
        await target.frameLocator('iframe#client-frame').locator(`.page[id="${id}"][editing="true"] bodycopy[contenteditable="true"]`).waitFor({ state: 'visible', timeout: 30000 });
        return;
      } catch (error) {
        // Only read-only editor navigation is retried. A mutation or unknown
        // save result still goes through its persisted recovery journal.
        if (error.name !== 'TimeoutError') throw error;
        if (attempt === 1) return observeReadiness(() => {throw error;}, 'Cargo editor is still loading');
      }
    }
  }
  async target(id, field, page = this.page) {
    const body = page.frameLocator('iframe#client-frame').locator(`.page[id="${id}"][editing="true"] bodycopy[contenteditable="true"]`);
    if (await body.count() !== 1 || await body.locator(':scope > column-set').count() !== 1 || await body.locator('column-set').count() !== 1) throw new Error('Native text requires exactly one direct, non-nested Columns component');
    const columns = body.locator(':scope > column-set > column-unit');
    const slots = await columns.evaluateAll(els => els.map(el => el.getAttribute('slot')));
    if (!equal(slots, ['0', '1'])) throw new Error('Native column structure drifted; refusing positional remapping');
    const target = columns.locator(`xpath=self::*[@slot="${field === 'left' ? '0' : '1'}"]`);
    if (await target.count() !== 1) throw new Error('Native field target is not unique');
    const supported = await target.evaluate(el => [...el.childNodes].every(node => node.nodeType === Node.TEXT_NODE || (node.nodeType === Node.ELEMENT_NODE && node.nodeName === 'BR')));
    if (!supported) throw new Error('Native field contains rich text, images or nested widgets; plain-text replacement refused');
    return target;
  }
  async readValues(spec, page = this.page) {
    const values = {};
    for (const field of spec.fields) values[field.id] = normalized('text', await (await this.target(spec.id, field.id, page)).innerText());
    return values;
  }
  async read(spec) {
    this.validatePage(spec); await this.go(spec.id);
    return this.readValues(spec);
  }
  async create() { throw new Error('Native page creation is not supported by this text adapter'); }
  async write(pageId, field) {
    this.validatePage({ id: pageId, fields: [field] });
    const target = await this.target(pageId, field.id);
    const otherSlot = field.id === 'left' ? '1' : '0';
    const body = this.page.frameLocator('iframe#client-frame').locator(`.page[id="${pageId}"] bodycopy`);
    const signature = async () => body.evaluate((el, slot) => ({
      other: el.querySelector(`column-unit[slot="${slot}"]`).innerHTML,
      siblings: [...el.childNodes].filter(child => child.nodeName !== 'COLUMN-SET').map(child => child.nodeType === Node.TEXT_NODE ? {text:child.textContent} : {html:child.outerHTML}),
      columns: [...el.querySelectorAll('column-unit')].map(unit => [...unit.attributes].map(a => [a.name, a.value])),
      layout: [...el.querySelector('column-set').attributes].map(a => [a.name, a.value])
    }), otherSlot);
    const before = await signature();
    this.actions++;
    await target.fill(field.value);
    const selectionInside = await target.evaluate(el => { const s = window.getSelection(); return !!s?.anchorNode && el.contains(s.anchorNode); });
    if (!selectionInside) throw new Error('Cargo selection is outside the managed field; refusing keyboard commit');
    // Cargo's rich editor did not persist fill alone during live calibration.
    // A real, reversible key pair commits its normal editor transaction.
    await this.page.keyboard.press('Space'); await this.page.keyboard.press('Backspace');
    if (!equal(before, await signature())) throw new Error('Adjacent native content changed unexpectedly; inspect the draft before continuing');
    if (await target.innerText() !== field.value) throw new Error('Native editor normalized text unexpectedly');
    // Keep the writer open while independent editor loads verify server state;
    // never reload away from a potentially unacknowledged autosave.
    const probe = await this.context.newPage(); probe.setDefaultTimeout(10000);
    try {
      let persisted = false;
      for (let attempt = 0; attempt < 4; attempt++) {
        await this.go(pageId, probe);
        const values = await this.readValues({ id: pageId, fields: [field] }, probe);
        if (values[field.id] === field.value) { persisted = true; break; }
      }
      if (!persisted) throw new Error('Native text did not persist in independent editor readback');
    } finally { await probe.close(); }
  }
  async screenshot(file) { await this.page.screenshot({ path: file, fullPage: true }); }
}
