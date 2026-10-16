import {observeStable,observeReadiness,remotePending,creationFailure} from './remote.mjs';
import { chromium } from 'playwright';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomic, jsonRead, lock } from './storage.mjs';
import { hash } from './model.mjs';

export class CargoDashboard {
  constructor(config) { this.config = config; this.actions = 0; }
  async open() {
    this.context = await chromium.launchPersistentContext(this.config.profileDir, {
      headless: this.config.headless, viewport: { width: 1440, height: 1000 }
    });
    if (this.budget && !this.budget.remaining()) { await this.context.close(); this.budget.check(); }
    this.page = this.context.pages()[0] || await this.context.newPage();
    this.page.setDefaultTimeout(this.config.remoteTimeoutMs ?? 45000);
    this.page.setDefaultNavigationTimeout(this.config.remoteTimeoutMs ?? 45000);
  }
  async dashboard() {
    const timeout = this.config.remoteTimeoutMs ?? 45000;
    // Dashboard hydration occasionally stalls during repeated authenticated
    // launches. A bounded reload is safe here: this path performs no writes.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.page.goto('https://cargo.site/', { waitUntil: 'domcontentloaded' });
        await this.page.locator('button.profile').waitFor({ state: 'visible', timeout });
        // Cargo nests the anchor inside role=button containers; Chromium can
        // omit its link role. The observed selected All anchor is stable.
        await this.page.locator('#all-button a[href="/"][aria-current="page"]').waitFor({ state: 'visible', timeout });
        await this.page.locator('.site[s-id], .no-sites-button').first().waitFor({ state: 'visible', timeout });
        return;
      } catch (error) {
        // The observed public Login button after the bounded hydration wait is
        // an expired/missing session, not permission to bypass account checks.
        if(await this.page.getByRole('button',{name:'Login ↗',exact:true}).isVisible().catch(()=>false))throw new Error('Cargo authentication expired or is missing; log in again with the dedicated profile before resuming the journal');
        if (attempt === 1) return observeReadiness(() => { throw error; }, 'Cargo dashboard is still loading; observation can resume later');
      }
    }
  }
  async account() {
    return observeReadiness(async () => {
    await this.page.locator('button.profile').click();
    const identity = this.page.getByRole('button', { name: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ });
    await identity.waitFor({ state: 'visible' });
    const address = (await identity.innerText()).trim();
    await this.page.keyboard.press('Escape');
    if (await identity.isVisible()) await this.page.locator('button.profile').click();
    await observeReadiness(() => identity.waitFor({state:'hidden'}), 'Account menu has not closed');
    return hash(address.toLowerCase());
    }, 'Cargo account identity is still loading');
  }
  async inventory({newSince, targetId, timeoutMs = this.config.remoteTimeoutMs ?? 45000} = {}) {
    if (this.page.url() !== 'https://cargo.site/') throw new Error('Site inventory requires the account dashboard');
    return observeStable(async () => ({
      sites: await this.page.locator('.site[s-id]').evaluateAll(els => els.map(el => ({
        id: el.getAttribute('s-id'), slug: el.getAttribute('s-url'),
        title: el.querySelector('.title-wrapper .title')?.textContent.trim(),
        private: !!el.querySelector('.site-private')
      }))),
      empty: await this.page.locator('.no-sites-button').isVisible()
    }), {timeoutMs, message:'Cargo site identities are still loading or ambiguous', accept: ({sites,empty}) => {
      if (sites.some(site => !/^\d+$/.test(site.id) || !/^[a-zA-Z0-9-]+$/.test(site.slug) || !site.title) || new Set(sites.map(s=>s.id)).size !== sites.length) return false;
      if (!sites.length && !empty) return false;
      if (targetId && !sites.some(s=>s.id===targetId)) return false;
      if (newSince && sites.filter(s=>!newSince.includes(s.id)).length !== 1) return false;
      return true;
    }}).then(result=>result.sites);
  }
  async createBlank(beforeIds, capture, submitting) {
    await this.page.goto('https://cargo.site/templates', { waitUntil: 'domcontentloaded' });
    await this.page.locator('.templates-nav .button-link').filter({ hasText: /^Blank$/ }).click();
    const card = this.page.locator('.template-site[s-id="3224257"]');
    await card.locator('button.duplicate').waitFor({ state: 'attached' });
    await card.hover();
    await submitting();
    this.actions++;
    await card.locator('button.duplicate').click();
    await this.page.waitForURL('https://cargo.site/', { timeout: 30000 });
    const candidates = (await this.inventory({newSince:beforeIds})).filter(site => !beforeIds.includes(site.id));
    if (candidates.length !== 1) throw new Error('Creation did not produce one uniquely observable new site');
    // Persist the ID immediately. If the process dies before this callback,
    // recovery blocks rather than adopting an unrelated dashboard difference.
    await capture(candidates[0]);
    return candidates[0];
  }
  async duplicatePrivate(source, beforeIds, capture, submitting) {
    const button = this.page.locator('.context-menu').getByRole('button', {name:'Duplicate', exact:true});
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.page.keyboard.press('Escape');
      const card = this.page.locator(`.site[s-id="${source.id}"]`);
      await card.hover();
      await card.locator('button.more-button').click();
      try { await button.waitFor({state:'visible'}); break; }
      catch (error) { if (attempt === 1 || error.name !== 'TimeoutError') throw error; }
    }
    // Menu preparation cannot create a copy. Persist the uncertain-outcome
    // boundary only when the native mutation control is ready to be clicked.
    await submitting();
    this.actions++;
    await button.click();
    await this.page.waitForFunction(ids => [...document.querySelectorAll('.site[s-id]')].some(el => !ids.includes(el.getAttribute('s-id'))), beforeIds, {timeout:45000});
    const candidates = (await this.inventory({newSince:beforeIds})).filter(site => !beforeIds.includes(site.id));
    if (candidates.length !== 1) throw new Error('Duplication did not produce one uniquely observable new site');
    await capture(candidates[0]);
    return candidates[0];
  }
  async editor(site) {
    await this.dashboard();
    await this.inventory({targetId:site.id});
    const edit = this.page.locator('.context-menu').getByRole('button', {name:'Edit',exact:true});
    for (let attempt=0; attempt<2; attempt++) {
      if (await edit.isVisible()) break;
      await this.page.keyboard.press('Escape');
      const card=this.page.locator(`.site[s-id="${site.id}"]`);
      await card.hover(); await card.locator('button.more-button').click();
      try { await edit.waitFor({state:'visible',timeout:5000}); break; }
      catch(error) { if(error.name!=='TimeoutError') throw error; if(attempt===1) throw remotePending('Cargo editor menu is not ready'); }
    }
    return observeReadiness(async () => {
      await edit.click();
      await this.page.waitForURL(url => url.hostname === `${site.slug}.cargo.site` && /^\/edit\/[A-Za-z0-9]+$/.test(url.pathname), {timeout:30000});
      await this.page.locator('iframe#client-frame').waitFor({state:'visible'});
      return this.page.url();
    }, 'Cargo editor is still loading');
  }
  async observation() {
    return Promise.all(this.context.pages().map(async page => ({
      url: page.url(), text: (await page.locator('body').innerText().catch(() => '')).slice(0, 6000)
    })));
  }
  async close() { await this.context?.close(); }
}

export async function createSite(config, requestKey, { driver = new CargoDashboard(config), sourceSiteId } = {}) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(requestKey) || ['__proto__', 'prototype', 'constructor'].includes(requestKey)) throw new Error('Invalid requestKey');
  if (sourceSiteId !== undefined && !/^\d+$/.test(sourceSiteId)) throw new Error('Source must be an observed native site ID');
  if (config.mode !== 'cargo') throw new Error('Native site creation requires cargo mode');
  const release = await lock(config.profileDir), runId = randomUUID();
  const registryPath = path.join(config.localRoot, 'native', `${config.profile}-sites.json`);
  const reportPath = path.join(config.localRoot, 'reports', `${runId}.json`);
  const operation = sourceSiteId ? 'duplicate-site' : 'create-site';
  const report = { runId, operation, requestKey };
  let result, record;
  try {
    const registry = await jsonRead(registryPath, { version: 1, account: null, requests: {} });
    await driver.open(); await driver.dashboard();
    const account = await driver.account();
    if (registry.account && registry.account !== account) throw new Error('Authenticated account differs from the site registry; refusing reuse or creation');
    registry.account = account;
    record = Object.hasOwn(registry.requests, requestKey) ? registry.requests[requestKey] : undefined;
    const before = await driver.inventory(record?.site?.id ? {targetId:record.site.id} : {});
    const reused = !!record;
    if (record && record.sourceSiteId !== sourceSiteId) throw new Error('Request key belongs to a different creation source');
    if (record?.status === 'preparing' && !record.site?.id) record = undefined;
    if (record) {
      if (!record.site?.id) throw new Error('Pending creation has no captured native identity; inspect its report and dashboard before recovery. No automatic retry.');
      const match = before.filter(site => site.id === record.site.id);
      if (match.length !== 1) throw new Error('Previously created site is not uniquely present; refusing to create a replacement');
      const editorUrl = record.site.slug === match[0].slug ? record.site.editorUrl : undefined;
      record.site = { ...match[0], ...(editorUrl ? { editorUrl } : {}) };
    } else {
      const source = sourceSiteId ? before.find(site => site.id === sourceSiteId) : undefined;
      if (sourceSiteId && !source?.private) throw new Error('Site duplication requires an observed private source site');
      record = { status: 'preparing', beforeIds: before.map(site => site.id), started: new Date().toISOString(), ...(sourceSiteId ? {sourceSiteId} : {templateId:'3224257'}) };
      registry.requests[requestKey] = record;
      await atomic(registryPath, registry);
      const capture = async site => {
        record.site = site; record.status = 'captured';
        await atomic(registryPath, registry);
      };
      const submitting = async () => { record.status = 'submitted'; await atomic(registryPath, registry); };
      await observeReadiness(() => source ? driver.duplicatePrivate(source, record.beforeIds, capture, submitting) : driver.createBlank(record.beforeIds, capture, submitting), 'Cargo creation is awaiting remote readiness or confirmation');
    }
    await driver.dashboard();
    const confirmed = await driver.inventory({targetId:record.site.id});
    if (confirmed.filter(site => site.id === record.site.id).length !== 1) throw new Error('Created site failed dashboard reload verification');
    if (sourceSiteId && !confirmed.find(site => site.id === record.site.id).private) throw new Error('Duplicated site is not verified private; inspect the captured identity');
    if (!record.site.editorUrl) record.site.editorUrl = await driver.editor(record.site);
    if (new URL(record.site.editorUrl).origin !== `https://${record.site.slug}.cargo.site` || !/^\/edit\/[A-Za-z0-9]+$/.test(new URL(record.site.editorUrl).pathname)) throw new Error('Unexpected editor URL');
    record.status = 'verified'; record.verified = new Date().toISOString();
    await atomic(registryPath, registry);
    result = { status: 'ok', operation, reused, site: record.site, dashboardSites: confirmed.length, browserWrites: driver.actions };
  } catch (error) {
    report.error = error.message;
    result = { ...creationFailure(error,record,'status','site'), operation, browserWrites: driver.actions };
    try { report.observation = await driver.observation(); } catch {}
  } finally {
    report.result = result;
    try { await atomic(reportPath, report); } finally { try { await driver.close(); } finally { await release(); } }
  }
  return { ...result, report: path.relative(config.localRoot, reportPath) };
}
