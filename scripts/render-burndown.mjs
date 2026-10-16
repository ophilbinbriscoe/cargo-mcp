import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('action-catalog.json', root), 'utf8'));
const milestones = {
  M0: 'Inventory, runtime and capability discovery',
  M1: 'Sites, pages, Columns and text',
  M2: 'Sets, assets and navigation',
  M3: 'Design, responsive layout and interactions',
  M4: 'Code, embeds, special widgets and metadata',
  M5: 'Publishing, workspace/account, access and domains',
  M6: 'Commerce'
};
const verified = catalog.actions.filter(a => a.implementation === 'verified').length;
const started = catalog.actions.filter(a => a.implementation === 'in_progress').length;
const lines = [
  '# Cargo MCP burndown', '',
  `Updated ${catalog.updated}. **${verified}/${catalog.actions.length} action families verified**, ${started} in progress, ${catalog.actions.length - verified - started} planned. These are action counts, not effort estimates.`, '',
  'Generated from [action-catalog.json](action-catalog.json) with `node scripts/render-burndown.mjs`. Change the catalog to update status. Read [SPEC.md](SPEC.md) for contracts, priorities and acceptance gates.', '',
  'A checked item means only its stated scope is implemented and verified. Documentation or a visible menu alone does not complete an item. `[LIVE]` records native acceptance; `[TEST]` records local tests; `[UI]` means the menu/control was observed; `[DOC]` means documentation evidence; `[INVESTIGATE]` means a required action or inferred contract still needs direct confirmation.', '',
  '## Coverage and implementation follow-ups', '',
  '- [x] Crawl linked Cargo 3 documentation; record hashes and extraction gaps in [docs/SOURCES.json](docs/SOURCES.json).',
  '- [x] Survey authenticated dashboard/editor controls; retain [UI evidence](docs/UI-AUDIT.md).',
  '- [ ] Complete conditional/selection-dependent settings enumeration, including all Backdrop parameters and inaccessible subscription/account states.',
  '- [ ] Add complete native identity mappings for nested Sets/components and large virtualized page trees.',
  '- [x] Add audited zero-write interrupted-save resolution with exact reviewed values, fresh readback and preservation-failure refusal (native MCP and regression validated).',
  '- [x] Add durable background jobs with bounded progress, cancellation and checkpointed resume (fixture/MCP validated).',
  '- [ ] Exercise native media upload interruption and replacement identity before advertising media round trips.', ''
];
for (const [id, title] of Object.entries(milestones)) {
  const actions = catalog.actions.filter(a => a.milestone === id);
  lines.push(`## ${id} — ${title}`, '', `${actions.filter(a => a.implementation === 'verified').length}/${actions.length} verified.`, '');
  for (const a of actions) {
    const evidence = a.evidence === 'live_verified' ? 'LIVE' : a.evidence === 'tested_local' ? 'TEST' : ['inferred', 'requirement'].includes(a.evidence) ? 'INVESTIGATE' : a.uiEvidence.length ? 'UI' : a.sources.length ? 'DOC' : 'INVESTIGATE';
    const marker = a.implementation === 'verified' ? 'x' : ' ';
    const state = a.implementation === 'in_progress' ? ' **IN PROGRESS**' : '';
    const effect = ['read', 'draft'].includes(a.effect) ? '' : ` · ${a.effect}`;
    lines.push(`- [${marker}] \`${a.id}\` — ${a.label}.${state} [${evidence}]${effect}${a.scope ? ` Scope: ${a.scope}` : ''}${a.validationConstraint ? ` Validation boundary: ${a.validationConstraint}` : ''}`);
  }
  lines.push('');
}
await writeFile(new URL('BURNDOWN.md', root), lines.join('\n'));
console.log(JSON.stringify({ actions: catalog.actions.length, verified, inProgress: started }));
