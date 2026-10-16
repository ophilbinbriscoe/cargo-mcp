# Cargo authoring MCP specification

Version 1 · 2026-10-15 · Cargo 3 · browser-backed, local execution.

The target is coverage of Cargo's semantic user actions through deterministic local workflows. An agent supplies intent or a manifest once; it does not inspect the DOM and choose the next click at each step. Developers can synchronize structured native content, and clients can continue editing it in Cargo.

## Inventory and evidence

[action-catalog.json](action-catalog.json) is the machine-readable action inventory. [BURNDOWN.md](BURNDOWN.md) is its human-readable implementation queue. Each row names an action family, configurable properties, effect, implementation milestone, supporting documentation and observed UI evidence. Values such as individual fonts, colors, numeric widths or product variants are parameters, not hundreds of separate MCP tools.

The catalog distinguishes three implementation states: `planned`, `in_progress`, and `verified`. Evidence is tracked separately: a documented action or visible menu entry is not an executable feature. `verified` applies only to the stated scope; for example, plain-text synchronization does not imply rich-text support. Fixture tests prove engine behavior, not native Cargo compatibility.

Public source coverage is indexed in [docs/SOURCES.json](docs/SOURCES.json), with content hashes and extraction gaps. The reproducible crawl is `node scripts/scrape-docs.mjs`; full source text stays in ignored `.local/documentation/`. The crawler returns a nonzero exit status for unreadable linked routes while retaining its successful captures and failure list. Seven commerce section routes had no standalone article; their content is covered on the main Commerce page. [docs/UI-AUDIT.md](docs/UI-AUDIT.md) records the authenticated survey. Do not describe the catalog as exhaustive for inaccessible subscription states, every conditional submenu, or future Cargo changes. Coverage gaps remain explicit work items.

## Tool boundary

| Interface | Contract |
|---|---|
| `cargo_capabilities` | Compact index by default; filter and paginate action support, constraints and source references. |
| `cargo_handoff_plan`, `cargo_collaborators_list` | Read-only site/account/member inspection for an Admin-access handoff. No primary-owner or billing-transfer claim. |
| `cargo_invite_collaborator`, `cargo_set_collaborator_role` | Separate explicit email/access mutations; account/role preconditions, journal-before-submit and observation-only retry. Fixture-tested, native mutation acceptance pending; [contract](docs/HANDOFF.md). |
| `cargo_create_site` | Stable request key creates or reuses a verified private Blank-template draft. |
| `cargo_duplicate_site` | Stable-key copy of an observed private source site; identity/reuse regression covered, native acceptance pending. |
| `cargo_plan` | Read current managed fields and produce a three-way plan without remote writes. |
| `cargo_reconcile` | Execute the supported field manifest; preserve client edits and report conflicts. |
| `cargo_pull` | Export supported remote-only changes to a new local manifest. |
| `cargo_compose` | Compose managed native pages with the supported component schema in one local batch. Its actual schema and validated limits are described in the README. |
| `cargo_compose_pull` | Export supported remote-only composition edits without rewriting the source or draft. |
| `cargo_actions_plan/apply/pull` | Typed native editor action manifests, initial preconditions, three-way baselines and bounded local reports. |
| `cargo_create_page`, `cargo_create_set`, `cargo_duplicate_page` | Stable-key native creation with captured generated IDs. |
| `cargo_create_style`, `cargo_duplicate_style` | Stable-key native text-style creation/duplication with captured selector, independent verification and unrelated CSS preservation. Consult the catalog for current native acceptance. |
| `cargo_fonts_import` | Register bounded WOFF1 files through Add Fonts with source identity, immutable snapshots and independent verification. |
| `cargo_files_import` | Stable-key file-library uploads with captured URL identities and explicit unknown-outcome recovery boundaries. |
| `cargo_media_import` | Batch uploads to page libraries and optional native insertion into explicitly empty Columns; source digest and native hash checkpoints. |
| `cargo_job_start/status/cancel/resume` | Detached deterministic workers with immutable snapshots, progress and safe checkpoint cancellation. Ordered workflows compose pages, register fonts, import files and media, then apply settings. |
| `cargo_status` | Report configured capabilities; authentication is verified when opening an operation. |
| CLI login / inspect | Dedicated-browser authentication and bounded local inspection artifacts. |

The action catalog is a specification, not a dynamic arbitrary-click dispatcher. Unsupported IDs must fail before mutation. The action batch executor uses an explicit contract registry; adding a catalog row never enables execution. `cargo_capabilities` with `contract: "pages.rename"` returns one current typed contract without loading the entire inventory into the agent context. New tools should group intent-level operations, rather than expose every click as an MCP call.

## Structured model

The complete model must represent the following entities. Only the narrow schemas in the current implementation are executable today.

| Entity | Required semantics |
|---|---|
| Account and site | Observed account identity, generated native site ID, Cargo URL, draft/public state, capabilities and role. |
| Page and Set | Managed key, generated native ID, title, parent, ordered children, desktop/mobile home flags, tags, thumbnail and access settings. |
| Component tree | Typed native nodes, parent slots, stable ownership, sibling ordering and unsupported-node preservation. Columns, galleries, text and media retain native editor identity. |
| Text | Plain text first; later explicit rich-text spans, marks, styles, lists and links. No blanket `innerHTML` replacement of mixed client content. |
| Assets | Confined local path, source digest, native asset identity, conversion metadata, usage locations, alt/caption and remote-replacement detection. |
| Styles and layout | Shared text styles; site defaults; page/component overrides; breakpoint-specific values; explicit reset-to-default operations. |
| Interactions | Native links, overlays, pinning, galleries, marquee, effects, Backdrops, media and navigation with typed settings. |
| Code | Site/page/snippet scope, expected hash, minimal patch, preview and rollback evidence. Arbitrary code remains an explicit escape hatch. |
| Operational entities | Users, folders, publishing, domains/DNS, account settings, commerce and orders remain separate from ordinary draft content manifests. |

Do not treat a logical manifest key as a Cargo ID. Persist mappings and capture generated identities immediately after creation. Positional mappings are acceptable only for an explicitly narrow schema that rejects structural drift, as the current two-column adapter does.

## Action contract

Every implemented action needs:

1. **Input validation:** typed parameters, limits, correct site/account/role and operation scope. Reject unsupported structure before starting the batch when possible.
2. **Deterministic locator/reader:** observed UI controls, bounded waits and semantic readback. A missing selector is an unknown UI state, not proof that content is absent.
3. **Precondition:** expected normalized value/hash or revision; fresh read immediately before mutation.
4. **Execution:** supported UI events in dedicated Chromium. No private API guessed from endpoints, no agent choosing intermediate steps, and no hidden whole-page replacement.
5. **Persistence verification:** wait for the relevant outcome, independently reload/read the native state, and verify editability where applicable. Visual appearance alone is insufficient.
6. **Recovery:** intent journal before mutation, captured native identity, outcome-specific retry rules and a durable checkpoint after verification.
7. **Result:** compact counts/IDs, unresolved/conflict counts, timing and a local report path. Detailed content and screenshots stay local.

Browser UI does not provide a cross-user atomic transaction. Pre-write comparison narrows the race but cannot eliminate a simultaneous collaborator edit. Operations should use a quiet editing window; durable batches support cancellation between verified steps.

## Reconciliation and identity

Compare the previous common baseline, current local intent and current native value. Local-only changes may be written; remote-only changes are preserved/exported; competing changes are conflicts. Equality can adopt a common baseline. Preserving a client edit must not silently advance the baseline and make a later stale local revision look safe.

Namespace checkpoints by account/profile, verified site, managed target, schema and binding version. Keep creation identity separate from mutable titles and URLs. If creation may have succeeded but no identity was captured, stop with evidence instead of guessing from a new dashboard item or creating another copy. Known captured identities can resume verification.

Omitted pages/fields are preserved by default. Deletion is an explicit operation, never inferred from a shortened manifest. Unsupported widgets remain owned by the client. Rich content must be rejected or represented semantically; it must not be flattened by a plain-text operation.

## Runtime and token budget

- One call may execute many local browser steps, with a profile lock preventing overlapping local sessions.
- `cargo_capabilities` returns a small index or a bounded page; the entire catalog is never injected automatically.
- Normal operation responses should remain within a few kilobytes; the initial live native tests returned hundreds of bytes. Do not include raw DOM, full screenshots or whole-site JSON in routine tool responses.
- Full plans, readback, conflicts and diagnostics are files with stable paths. Provide filtered inspection for an exception rather than an open-ended agent repair loop.
- No model/API dependency is allowed in the executor. Browser failures terminate with typed diagnostics. A future repair workflow is separate and opt-in.
- Synchronous tools wait for completion; optional durable jobs provide progress, cooperative cancellation and checkpointed resume for reconcile, compose, fonts/files/media import, actions, native creation and ordered assembly workflows. Recognized remote readiness returns retryable pending results; workers back off locally and defer after a bounded retry budget. Unknown submission outcomes never automatically resubmit. See [remote operation contract](docs/REMOTE-OPERATIONS.md).

## Effects and authority

Action metadata distinguishes reads, draft writes, deletion, publication, account changes, messages, money movement and external-system steps. This is part of the operation contract, not a blanket per-click confirmation flow. Existing user authorization applies; ordinary authorized draft batches proceed without repeated prompts.

Publishing, purchases, refunds, collaborator invitations, contact submissions, access changes and destructive operations must never be side effects of a generic content sync. Their eventual tools need explicit operation intent and a concrete target/result. During this implementation task those controls are inventoried, not exercised. External registrar, payment-provider and email-provider setup is represented as a dependency rather than falsely advertised as a Cargo-native action.

Secrets are session material or secret references, not manifest text. Keep browser profiles, full UI evidence and private content under ignored local paths. The public action catalog contains no account credentials.

## Milestones and acceptance

| Milestone | Deliverable |
|---|---|
| M0 | Inventory, capability discovery, deterministic runtime, evidence and regression harness. |
| M1 | Private sites, managed page creation, initial naming, Columns and plain-text round trips. |
| M2 | Sets, ordering, reusable section composition, assets, native image placement/replacement and navigation. |
| M3 | Typography, layout, mobile overrides, gallery/index/marquee/media presentation and effects. |
| M4 | Code, embeds, special widgets and metadata. |
| M5 | Publishing/access, dashboard/account/users, domains and external-service boundaries. |
| M6 | Products, checkout, shipping, taxes and order operations. |

Before marking an action verified: test its actual MCP path against the private native draft where possible; confirm reload persistence and expected native structure; repeat without additional writes/creation/uploads; preserve unrelated content; exercise client-edit conflict/pull/adoption where applicable; and test interrupted/ambiguous outcomes. Use fixture/unit tests for failure injection and a separate recorded native acceptance run. Record precise limitations instead of expanding a feature claim from one successful example.

See [docs/VALIDATION.md](docs/VALIDATION.md) for measured live behavior and [docs/CALIBRATION.md](docs/CALIBRATION.md) for remaining native engineering.

## Independence boundary

This MCP is a standalone Cargo authoring vertical. Its runtime, action contracts, examples and tests must not import or depend on any particular site, content inventory, design system or repository layout. Project requirements may order the existing capability backlog, but project conversion, templates and assembly adapters belong outside this package. Native Cargo semantics and observed controls determine each implementation contract.

### Explicit interrupted-save review

`cargo_actions_resolve` is a zero-browser-write reconciliation operation. A reviewed
manifest supplies the exact pending desired value as `expected` and the exact
observed native value as `value`, with a required review reason. Two native reads
must match the reviewed value. The prior journal is retained in an audit report;
known preservation failures and stale reviews remain blocked. This resolves
platform-normalized outcomes without editing journal files or relaxing ordinary
comparison semantics. See `docs/ACTIONS.md` for the contract and limitations.
