import { z } from 'zod';
import path from 'node:path';
import { CargoDashboard } from './native-sites.mjs';
import { atomic, jsonRead, lock } from './storage.mjs';
import { hash, equal } from './model.mjs';
import { observeStable, observeReadiness, operationFailure, delay, remoteBudget, remotePending } from './remote.mjs';

const email = z.email().max(254).transform(value => value.toLowerCase());
const role = z.enum(['admin', 'editor', 'viewer']);
const requestKey = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
  .refine(value => !['__proto__', 'prototype', 'constructor'].includes(value));
export const collaboratorListInput = z.object({ nativeSiteId: z.string().regex(/^\d+$/) }).strict();
export const handoffPlanInput = collaboratorListInput.extend({ recipientEmail: email }).strict();
export const collaboratorInviteInput = handoffPlanInput.extend({
  requestKey, expectedAccountHash: z.string().regex(/^[a-f0-9]{64}$/), role
}).strict();
export const collaboratorRoleInput = collaboratorInviteInput.extend({ expectedRole: role }).strict();
export const handoffLimits = {
  method: 'admin_collaboration', primaryOwnershipTransfer: 'not_established',
  subscriptionTransfer: false, cargoDomainAccountTransfer: false,
  recipientAcceptance: 'Must be confirmed separately; a listed role does not prove invitation acceptance.',
  billing: 'No subscription purchase/cancellation or domain reconnection is performed.',
  sourceAccess: 'Retained; removal of the original account is not part of this operation.',
  sources: ['https://cargo.site/docs/thumbnail-index', 'https://docs.cargo.site/collaborating']
};
const panelSelector = '.uiWindow[window-name="editors"]';
const label = value => value[0].toUpperCase() + value.slice(1);

export function normalizeMembers(rows) {
  if (!rows.length || rows.length > 200) throw new Error('Users panel is empty or exceeds the 200-member observation bound');
  const members = rows.map(row => ({ email: email.parse(row.email.trim()), role: row.pending ? null : role.parse(row.role.trim().toLowerCase()), state: row.pending ? 'invited' : 'member', locked: !!row.locked || !!row.pending }));
  if (new Set(members.map(m => m.email)).size !== members.length) throw new Error('Ambiguous duplicate member email');
  return members.sort((a, b) => a.email.localeCompare(b.email));
}

export class CargoCollaborators extends CargoDashboard {
  get waitMs() { return Math.max(1, Math.min(this.config.remoteTimeoutMs ?? 45000, this.budget?.remaining() ?? Infinity)); }
  ensureActive() { this.budget?.check(); }
  get panel() { return this.page.locator(panelSelector); }
  async users(siteId) {
    await this.dashboard();
    const site = (await this.inventory({ targetId: siteId })).find(s => s.id === siteId);
    if (!site) throw new Error('Requested site is not accessible');
    const card = this.page.locator(`.site[s-id="${siteId}"]`);
    await card.hover(); await card.locator('button.more-button').click();
    await this.page.locator('.context-menu').getByRole('button', { name: 'Users', exact: true }).click();
    await observeReadiness(() => this.panel.locator('.email-printed').first().waitFor(), 'Cargo Users panel is still loading');
    return this.members();
  }
  async members() {
    return observeStable(async () => { const rows = await this.panel.locator('.user:not(.editable)').evaluateAll(rows => rows.map(row => ({
      email: row.getAttribute('title') || row.querySelector('.email-printed')?.textContent || '',
      pending: row.classList.contains('pending') && !!row.querySelector('.invited'),
      role: row.querySelector('.user-role-button')?.textContent ?? '',
      locked: !!row.querySelector('.user-role-button.disabled,.user-role-button:disabled')
    })));
      if (!rows.length || rows.some(row => !row.email.trim() || (!row.pending && !row.role.trim()))) throw remotePending('Cargo member rows are still loading');
      return normalizeMembers(rows);
    }, { timeoutMs: this.waitMs, message: 'Cargo members are still changing' });
  }
  async selectRole(button, desired, beforeCommit = async () => {}) {
    if (await button.evaluate(e => e.disabled || e.classList.contains('disabled'))) throw new Error('Cargo has locked this role control');
    // Cargo's role menu is a press/drag/release control, not a click dropdown.
    await button.hover(); await this.page.mouse.down();
    try {
      const menuChoice = this.page.locator('.menu-ui label[type="checkbox"]').filter({
        has: this.page.locator('.checkbox-label', { hasText: new RegExp('^' + label(desired) + '$') })
      });
      await menuChoice.waitFor({ timeout: this.waitMs });
      if (await menuChoice.evaluate(e => e.classList.contains('disabled'))) throw new Error('Cargo has disabled the requested role');
      await menuChoice.hover();
      // Cargo's public checkbox UI ignores pointer-up during its first 150ms.
      // Wait past that guard before the single submission boundary.
      await delay(200); this.ensureActive(); await beforeCommit(); this.ensureActive(); await this.page.mouse.up();
      await observeStable(() => button.innerText(), {accept: text => text.trim().toLowerCase() === desired, timeoutMs: this.waitMs, message: 'Cargo role control is still updating'});
    } catch (error) {
      await this.page.mouse.move(0, 0); await this.page.mouse.up(); throw error;
    }
  }
  async prepareInvite(recipient, desired) {
    const field = this.panel.locator('.user.editable [contenteditable="true"]');
    await field.fill(''); await field.pressSequentially(recipient, {delay: 10});
    const submit = this.panel.getByRole('button', { name: 'Invite', exact: true });
    await observeStable(() => submit.evaluate(e => !e.disabled && !e.classList.contains('disabled')), {accept: ready => ready, timeoutMs: this.waitMs, message: 'Cargo is still validating the invitation recipient'});
    const button = this.panel.locator('.user.editable .user-role-button');
    if ((await button.innerText()).trim().toLowerCase() !== desired) await this.selectRole(button, desired);
    if ((await field.innerText()).trim().toLowerCase() !== recipient || (await button.innerText()).trim().toLowerCase() !== desired) throw new Error('Invite form does not match requested recipient/role');
    await observeStable(() => submit.evaluate(e => !e.disabled && !e.classList.contains('disabled')), {accept: ready => ready, timeoutMs: this.waitMs, message: 'Cargo invitation is unavailable or still validating the recipient'});
    this.preparedInvite = {recipient, desired};
    await this.validateInvite();
  }
  async validateInvite() {
    if (!this.preparedInvite) throw new Error('Invitation has not been prepared');
    const {recipient, desired} = this.preparedInvite;
    const field = this.panel.locator('.user.editable [contenteditable="true"]');
    const selected = this.panel.locator('.user.editable .user-role-button');
    const suggestions = await this.panel.locator('.visible-hint,.suggestion').allTextContents();
    if ((await field.innerText()).trim().toLowerCase() !== recipient ||
        (await selected.innerText()).trim().toLowerCase() !== desired || suggestions.some(s => s.trim())) {
      throw new Error('Invitation recipient/role changed or autocomplete could alter the address');
    }
  }
  async invite(submitting) {
    await this.validateInvite(); this.ensureActive(); await submitting(); await this.validateInvite(); this.ensureActive(); this.actions++;
    await this.panel.getByRole('button', { name: 'Invite', exact: true }).click({timeout: this.waitMs});
  }
  async setRole(recipient, desired, submitting) {
    const rows = this.panel.locator('.user:not(.editable)');
    const row = rows.filter({ has: this.page.locator('.email-printed', { hasText: new RegExp('^' + recipient.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }) })
      .or(this.panel.locator(`.user:not(.editable)[title=${JSON.stringify(recipient)} i]`));
    if (await row.count() !== 1) throw new Error('Member is not uniquely present');
    await this.selectRole(row.locator('.user-role-button'), desired, async () => { await submitting(); this.actions++; });
  }
}

export function planHandoff(members, recipient) {
  const member = members.find(m => m.email === recipient);
  return {
    ...handoffLimits,
    recipientState: member ? { listed: true, role: member.role, state: member.state ?? 'member', locked: member.locked } : { listed: false },
    next: !member ? { tool: 'cargo_invite_collaborator', role: 'admin' }
      : member.state === 'invited' ? { action: 'await_recipient_acceptance' }
      : member.role === 'admin' ? { action: 'confirm_recipient_access' }
      : member.locked ? { action: 'manual_review', reason: 'Cargo has locked this role control' }
      : { tool: 'cargo_set_collaborator_role', role: 'admin', expectedRole: member.role }
  };
}

async function openTarget(driver, siteId) {
  await driver.open(); await driver.dashboard();
  const accountHash = await driver.account();
  const site = (await driver.inventory({ targetId: siteId })).find(s => s.id === siteId);
  if (!site) throw new Error('Requested site is not accessible');
  return { accountHash, site };
}
export async function inspectHandoff(config, raw, { driver = new CargoCollaborators(config), list = false } = {}) {
  const input = (list ? collaboratorListInput : handoffPlanInput).parse(raw);
  if (config.mode !== 'cargo') throw new Error('Cargo access inspection requires cargo mode');
  const release = await lock(config.profileDir);
  const budget = remoteBudget(config.operationTimeoutMs ?? 180000); driver.budget = budget;
  try {
    const target = await budget.run(() => openTarget(driver, input.nativeSiteId)), members = await budget.run(() => driver.users(input.nativeSiteId));
    return { status: 'ok', ...target, ...(list ? { members } : planHandoff(members, input.recipientEmail)), browserWrites: driver.actions };
  } catch (error) { return { ...operationFailure(error), browserWrites: driver.actions }; }
  finally { try { await driver.close(); } finally { await release(); } }
}

// Email/access mutations have separate explicit tools, never generic draft batches.
// Journaling precedes submission; any uncertain outcome is observation-only on retry.
export async function changeCollaborator(config, raw, { driver = new CargoCollaborators(config), operation = 'invite' } = {}) {
  if (!['invite', 'role'].includes(operation)) throw new Error('Unknown collaborator operation');
  const input = (operation === 'invite' ? collaboratorInviteInput : collaboratorRoleInput).parse(raw);
  if (config.mode !== 'cargo') throw new Error('Cargo access changes require cargo mode');
  const release = await lock(config.profileDir);
  const budget = remoteBudget(config.operationTimeoutMs ?? 180000); driver.budget = budget;
  const file = path.join(config.localRoot, 'access', `${config.profile}.json`);
  let record, registry, reviewedRequest = false;
  const recipientHash = hash(input.recipientEmail);
  const intent = hash({ ...input, operation });
  try {
    const { accountHash } = await budget.run(() => openTarget(driver, input.nativeSiteId));
    if (operation === 'role' && recipientHash === accountHash) throw new Error('Changing the authenticated account role is outside the handoff scope');
    if (accountHash !== input.expectedAccountHash) throw new Error('Authenticated account differs from the reviewed account');
    registry = await jsonRead(file, { version: 1, accountHash, requests: {} });
    if (registry.accountHash !== accountHash) throw new Error('Authenticated account differs from the access journal');
    record = registry.requests[input.requestKey];
    if (record && record.intent !== intent) throw new Error('Request key belongs to a different access change');
    reviewedRequest = true;
    const unresolved = Object.entries(registry.requests).find(([key, r]) => key !== input.requestKey && r.siteId === input.nativeSiteId && r.recipientHash === recipientHash && ['submitted', 'review'].includes(r.phase));
    if (unresolved) throw new Error('An unresolved access change already exists for this recipient; resume its original request key');
    const before = await budget.run(() => driver.users(input.nativeSiteId));
    const member = before.find(m => m.email === input.recipientEmail);
    const matches = member?.role === input.role;
    const compact = rows => rows.map(m => ({ emailHash: hash(m.email), role: m.role, locked: m.locked }));
    const others = rows => compact(rows.filter(m => m.email !== input.recipientEmail));
    if (record && ['submitted', 'confirmed', 'review'].includes(record.phase)) {
      if (record.phase === 'review') throw new Error('Prior preservation failure requires manual review');
      if (!equal(others(before), record.others)) {
        record.phase = 'review'; await atomic(file, registry);
        throw new Error('Other site members changed; access recovery requires review');
      }
      if (!matches && member?.role && record.phase === 'submitted') {
        record.phase = 'review'; await atomic(file, registry);
        throw new Error('Recipient has a different role after submission; manual review required');
      }
      if (!matches) throw new Error('Prior access change is unconfirmed or has changed; no automatic resubmission');
      record.phase = 'confirmed'; await atomic(file, registry);
      return { status: 'ok', outcome: 'role_observed', role: input.role, reused: true, browserWrites: driver.actions, ...handoffLimits };
    }
    if (matches) {
      registry.requests[input.requestKey] = {intent, siteId: input.nativeSiteId, recipientHash, operation, role: input.role, phase: 'confirmed', others: others(before)};
      await atomic(file, registry);
      return { status: 'ok', outcome: 'already_listed_with_role', role: input.role, browserWrites: driver.actions, ...handoffLimits };
    }
    if (operation === 'invite' && member) throw new Error('Recipient is already listed (possibly invited); do not resend. Await acceptance or review a separate role change');
    if (operation === 'role' && (!member || member.locked || member.role !== input.expectedRole)) throw new Error('Member role precondition failed or Cargo locked the member');
    record = { intent, siteId: input.nativeSiteId, recipientHash, operation, role: input.role, phase: 'preparing', others: others(before) };
    registry.requests[input.requestKey] = record; await atomic(file, registry);
    if (operation === 'invite') await budget.run(() => driver.prepareInvite(input.recipientEmail, input.role));
    const submitting = async () => {
      if (!equal(await budget.run(() => driver.members()), before)) throw new Error('Members changed while preparing; review a new plan');
      budget.check(); record.phase = 'submitted'; await atomic(file, registry); budget.check();
    };
    if (operation === 'invite') await budget.run(() => driver.invite(submitting));
    else await budget.run(() => driver.setRole(input.recipientEmail, input.role, submitting));
    const after = await budget.run(() => observeStable(() => driver.users(input.nativeSiteId), {
      timeoutMs: Math.min(config.remoteTimeoutMs ?? 45000, budget.remaining()), accept: rows => rows.some(m => m.email === input.recipientEmail && m.role === input.role),
      message: 'Access change submitted; awaiting listed role. Repeat this request to observe, never resend.'
    }));
    if (!equal(others(after), record.others)) { record.phase = 'review'; await atomic(file, registry); throw new Error('Other site members changed; manual preservation review required'); }
    record.phase = 'confirmed'; await atomic(file, registry);
    return { status: 'ok', outcome: 'role_observed', role: input.role, browserWrites: driver.actions, ...handoffLimits };
  } catch (error) {
    if (reviewedRequest && record?.phase === 'submitted') return { status: 'pending', phase: 'awaiting_confirmation', retryable: true, message: 'Submission may have happened. Repeat the same request to inspect only; no automatic resend.', browserWrites: driver.actions };
    return { ...operationFailure(error), browserWrites: driver.actions };
  } finally { try { await driver.close(); } finally { await release(); } }
}

export function registerHandoff(server, loadConfig) {
  const definitions = [
    ['cargo_collaborators_list', collaboratorListInput, true, (c, i) => inspectHandoff(c, i, { list: true }), 'Read native site members and roles (maximum 200); no access changes.'],
    ['cargo_handoff_plan', handoffPlanInput, true, inspectHandoff, 'Inspect an Admin-access handoff. Returns the account hash, recipient role, next explicit operation and ownership/billing limitations. No invitations or mutations.'],
    ['cargo_invite_collaborator', collaboratorInviteInput, false, changeCollaborator, 'Explicitly send one site invitation with the reviewed account hash and role. Stable request key; uncertain submissions only observe on retry. This emails the recipient. Native submission acceptance is not yet live-validated.'],
    ['cargo_set_collaborator_role', collaboratorRoleInput, false, (c, i) => changeCollaborator(c, i, { operation: 'role' }), 'Explicitly change an existing member role with account and old-role preconditions. Separate from draft sync; does not transfer primary ownership or billing. Native mutation acceptance is not yet live-validated.']
  ];
  for (const [name, inputSchema, readOnly, run, description] of definitions) server.registerTool(name, {
    description, inputSchema, annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: true, openWorldHint: true }
  }, async input => {
    try { const result = await run(await loadConfig(), input); return { content: [{ type: 'text', text: JSON.stringify(result) }], isError: result.status === 'blocked' }; }
    catch (error) { return { content: [{ type: 'text', text: JSON.stringify({ status: 'blocked', message: error.message.slice(0, 300) }) }], isError: true }; }
  });
}
