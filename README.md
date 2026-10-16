# Cargo MCP — local batch authoring MVP

**Native private-site creation, pages, Sets, identified Columns components, media, fonts and typed editor actions are implemented.** Each live-validated scope is recorded in [BURNDOWN.md](BURNDOWN.md); broader authoring coverage remains incomplete. Durable workers run without an agent between browser actions.

| Operation | Current scope |
|---|---|
| `cargo_handoff_plan`, `cargo_collaborators_list` | Read-only Admin-access handoff planning and member inventory; see [handoff boundaries](docs/HANDOFF.md). |
| `cargo_invite_collaborator`, `cargo_set_collaborator_role` | Separate explicit access changes with stable-key recovery. Fixture-tested; live submission validation pending. |
| `cargo_duplicate_site` | Copies an observed private site with source-bound request keys and captured identity; native validation pending. |
| `cargo_create_site` | Creates one private Cargo draft from the observed Blank Template UI; records its native ID and editor URL; same request key reuses it without another creation. |
| `cargo_plan`, `cargo_reconcile`, `cargo_pull` with `nativeTarget` | Existing native page with exactly one non-nested, two-column component; plain-text `left` and/or `right` fields. Actual Cargo page IDs required. |
| Fixture reconciliation | Page creation, text, normalized column settings, file-input upload and alt text; tests engine behavior, **not** full Cargo compatibility. |
| `cargo_compose` | Creates managed native pages with initial titles and one default two-column layout with explicit content ownership; reconciles managed text with checkpoints and conflicts. |
| `cargo_compose_pull` | Exports remote-only text changes into a new local composition manifest; live-validated export and zero-write adoption preserve the source manifest. |
| `cargo_capabilities` | Compact, filterable action catalog distinguishing documented, UI-observed and verified support. |
| `cargo_create_page`, `cargo_create_set`, `cargo_duplicate_page` | Native blank page/Set creation or page duplication with stable request keys, captured identities and no-op retries. Blank creation imposes no layout. |
| Native component actions | Multiple direct Columns components, each with 1–12 slots, addressed by explicit saved IDs; rich text, images, galleries and widgets preserve neighboring components. |
| `cargo_create_style`, `cargo_duplicate_style` | Native text-style creation/duplication with captured selectors and stable keys; see [native styles](docs/NATIVE-STYLES.md) and the catalog for each verified scope. |
| `cargo_fonts_import` | Register original WOFF1 files with source identity, byte verification and safe checkpoints; see [native fonts](docs/NATIVE-FONTS.md). |
| `cargo_files_import` | File-library uploads with stable keys, captured URLs, reload verification and duplicate prevention; see [file import](docs/FILES.md) for verified formats. |
| Native video actions | MP4 insertion, autoplay/mute/loop settings and readback with original asset identity; see [native video](docs/NATIVE-VIDEO.md). |
| `cargo_media_import` | Native image uploads to page libraries, optional insertion into empty Columns, captured hashes and client-replacement preservation. |
| `cargo_actions_resolve` | Explicit reviewed adoption of an interrupted save, with exact readbacks, an audit reason and zero browser writes; preservation-failure latches remain blocked. |
| `cargo_actions_plan/apply/pull` | Typed page/tree/layout/style and other editor contracts; see per-action acceptance scope. |
| `cargo_job_start/status/cancel/resume` | Durable background batches and ordered page → fonts → files → media → settings workflows with immutable snapshots. |
| Arbitrary layouts, publishing, commerce enrollment | Not covered by the verified assembly workflow. |

This package is an independent Cargo authoring tool. It needs no site repository, templates, content inventory or design system. There is no LLM SDK or model API key, and no agent between browser actions.

## Install

Node 22+ is required. Run commands from the package directory. Example configurations use `workspaceRoot: "."`, so their manifests and assets resolve within this package; set an explicit external workspace root for your own project inputs.

The installation and input workspace can be separate directories. Browser profiles, journals and reports stay in the installation's ignored `.local/` directory. Background jobs copy their validated manifests and assets into an isolated snapshot there; workers read that snapshot without requiring the original project directory to remain available.

```sh
cd cargo-mcp
npm ci
npm run browser:install
npm run check
```

## Native Cargo session and site creation

```sh
cp examples/cargo.config.json config.local.json
npm run login
npm run cli -- create-site my-draft-request
```

Login opens a separate visible Chrome for Testing profile. Sign in manually, then press Enter in the terminal. The profile is separate from personal browsers and ignored by Git. Subsequent operations run headlessly. Credentials are never stored in examples or source code.

`cargo_create_site` accepts `{"requestKey":"my-draft-request"}`. Keep that key stable across retries. The action uses observed Cargo UI controls: authenticated dashboard → Templates → Blank category → Blank Template's duplicate button. It then verifies the resulting native site on a reloaded dashboard and opens Edit to capture the real editor URL. It never clicks publish, domain purchase or subscription controls.

A creation registry stores a hash of the observed account identity, request key and verified native site identity. Account changes, missing sites and unknown post-submit outcomes stop the operation. A crash before capturing a native ID **does not** automatically adopt an unrelated new dashboard site or create another one. A captured ID can resume verification. Deleting the registry removes duplicate protection; retain it.

The native dashboard parser currently supports the observed Cargo-generated subdomain identifiers. Custom-domain dashboard semantics are not calibrated. If a verified site's Cargo slug changes, its editor URL is re-derived.

## Native text reconciliation

Copy `examples/native-text.config.json` to `config.local.json` and set `nativeTarget` to a request key created above. Obtain the actual page ID from the returned editor URL, for example the final segment of `/edit/L…`.

The target page must already contain one direct native Columns component, with two `column-unit` slots in order `0`, `1`. Prepare it in Cargo's ordinary editor or use `cargo_compose` to create managed pages and Columns. Use `examples/native-text.manifest.json` as the schema example and replace its placeholder page ID.

```sh
npm run cli -- plan path/to/native-text.manifest.json
npm run cli -- reconcile path/to/native-text.manifest.json
npm run cli -- pull path/to/native-text.manifest.json
```

On first synchronization, existing different content is a conflict. Adopt the actual current text into the manifest first to establish a common baseline. Later calls can update local-only changes while preserving remote-only client edits.

The adapter verifies the authenticated account, recorded native site ID, private-draft indicator and exact editor origin/page path. It checks native structure before every operation. Rich text, nested widgets or images **inside the selected text field** are rejected rather than flattened. Other column content, neighboring body nodes and column settings are preserved. Column slots are structural identities, not general component IDs: adding/reordering/nesting Columns stops the adapter. Replacing a layout with the same structure cannot be distinguished from content edits beyond the three-way comparison; arbitrary layout round trips remain out of scope.

Cargo did not persist Playwright `fill()` alone during calibration. The adapter verifies the selection is inside the target and uses a real, reversible Space/Backspace key pair to commit the ordinary editor transaction. A separate editor load verifies persisted content while the writer remains open, then the engine reloads and checks again. Unexpected text normalization or neighboring changes stops the operation and retains its journal.

## Native page composition

Use the same `nativeTarget` config and `examples/compose.manifest.json`. Each stable managed page key maps to a captured Cargo page ID; do not change keys merely to retry.

```sh
npm run cli -- compose path/to/compose.manifest.json
npm run cli -- compose-pull path/to/compose.manifest.json
```

One `cargo_compose` call creates each missing native page, names it, inserts default native Columns, fills text-owned fields and verifies reload persistence. Optional `mediaSlots`, `richSlots`, `gallerySlots`, and typed `widgetSlots` reserve empty Columns for their respective content. Subsequent plain-text updates preserve those slots; reservation ownership is immutable. See [workflow examples](docs/WORKFLOWS.md) and each action’s validation scope. Existing mapped pages use three-way text reconciliation. Initial titles are immutable in this interface: a requested title change reports a conflict, and a client title change is preserved. Set/tree operations and layout settings use separate typed action interfaces. Composition itself retains one two-column layout; extra components and arbitrary column structures remain unsupported.

The page's generated ID is captured before naming. Unknown creation without an ID blocks recreation; unresolved title outcomes block rather than guessing a rename. Unknown Columns insertion is read back and never blindly repeated. Unknown text saves resume only when prior or intended content can be established. Additional content or unsupported structure stops composition. Pages omitted from a manifest are untouched.

`cargo_compose_pull` exports remote-only text changes to a new composition file without touching the source or baselines. Reconcile that export to adopt the client edit. Conflicts and title changes remain unresolved. Composition baselines are separate from the existing field-manifest engine; use one reconciliation interface per managed page to avoid independent baselines.

Native composition manifests allow up to 25 pages, two plain-text fields per page and 20,000 characters per field. This is a narrow first implementation of the broader [action spec](SPEC.md); see [burndown](BURNDOWN.md) for remaining work and [authenticated UI observations](docs/UI-AUDIT.md) for evidence.

## Native action batches and durable jobs

[Native action batches](docs/ACTIONS.md) add typed page/settings/layout/code operations with plan, apply and pull. Only explicit contracts execute; the catalog distinguishes implemented contracts from live-verified scopes. Native blank-page/Set creation and page duplication use separate stable request keys and captured generated IDs.

[Native component actions](docs/NATIVE-COMPONENTS.md) operate independently of the two-column composer. A standalone page can contain multiple identified native Columns components, each with 1–12 slots. Rich text, images, galleries and widgets address the selected component without replacing neighboring content. `pageKey` resolves verified standalone creation and duplication requests as well as composition pages.

`cargo_job_start` supports `reconcile`, `compose`, `fonts-import`, `files-import`, `media-import`, `actions-apply`, an ordered `workflow`, and native `create-site`, `duplicate-site`, `create-page`, `create-set`, `duplicate-page` jobs. See [workflow manifests and page keys](docs/WORKFLOWS.md). It snapshots input and starts a durable local worker; `cargo_job_status`, `cargo_job_cancel` and `cargo_job_resume` operate on the returned job ID. Jobs survive MCP server restarts and cancel at safe checkpoints. Recognized remote-readiness delays retry locally with bounded backoff, then defer for explicit resume. See [remote operation states and creation manifests](docs/REMOTE-OPERATIONS.md). A hard crash may leave a browser lock that must be inspected before resuming.

## MCP client setup

Generic stdio configuration, using absolute paths:

```json
{
  "mcpServers": {
    "cargo-local": {
      "command": "node",
      "args": ["/ABSOLUTE/PROJECT/cargo-mcp/src/server.mjs"],
      "env": {
        "CARGO_MCP_CONFIG": "/ABSOLUTE/PROJECT/cargo-mcp/config.local.json"
      }
    }
  }
}
```

Tools include discovery/status, private site/page/Set creation, text reconciliation, media import, action plan/apply/pull and durable job start/status/cancel/resume. Use MCP tool discovery for the complete current signatures. The manifest tools take only `{"manifest":"path/inside/workspace.json"}`. One call performs the entire local workflow. Full DOM snapshots, screenshots and page content are not returned to the model by default.

Prefer background workflows for long batches. With MCP TypeScript SDK v2, client timeout options are the second argument to `callTool(params, {timeout: 300000})`. Set the client's request timeout for the batch size; live text verification used 180 seconds as an upper bound. Synchronous tools wait for completion; optional background tools return a durable job handle. Durable jobs are available through `cargo_job_start/status/cancel/resume`; cancellation occurs at safe checkpoints, and process interruption preserves the write journal.

`cargo_status` reports configured capabilities, not a fresh authentication check.

## Three-way reconciliation and deterministic pull

| Situation | Result |
|---|---|
| Local equals remote | Adopt as common baseline |
| Only local differs | Write, verify persistence, advance baseline |
| Only remote differs | Preserve/export; retain common baseline |
| Both differ | Conflict; write neither version |
| First sync finds different existing content | Conflict; no implicit overwrite |
| Manifest omits a field/page | Leave remote and baseline untouched |

`cargo_pull` writes a **new valid manifest** under `.local/reports/`, importing remote-only text/column changes and known-image alt changes. It never rewrites the source manifest or editor. Reconcile the export to adopt those client changes. Unknown media replacements and remote deletions remain unresolved; conflicts remain unchanged. Normalized report readback is not itself an importable manifest.

The original native field adapter supports text only; broader field-manifest media/column pull semantics apply to the fixture. Native images and layout settings now use their separate typed interfaces. Baselines are isolated by mode, configured target, logical site, editor origin, profile and binding version.

Each write checks the remote value again immediately beforehand. A browser UI cannot offer atomic compare-and-swap across another human's edit. Use a quiet editing window during a batch. The engine preserves unknown/unmanaged fields and has no delete, force-overwrite or publish operation.

## Compact output and local recovery

Normal tool results contain counts, IDs and local artifact paths. **Live native text responses measured 259–360 bytes; composition responses measured 196–206 bytes** for write/no-op/preserve/conflict/pull/adopt calls. This is evidence for the tested case, not a promise that browser execution is instantaneous. Creation results are also bounded and contain only site metadata.

`.local/profiles/` contains sessions; `.local/native/` native identity registries; `.local/state/` field baselines and pending writes; `.local/compose/` managed page identities and composition checkpoints; `.local/reports/` full readback/conflicts and diagnostics. These files are ignored by Git; reports may contain private content. Keep them local unless reviewed for sharing.

After interruption, rerun the same configuration/manifest. If a pending write persisted, acknowledge it without repeating; if its prior value remains, re-plan; if neither matches, stop for focused inspection. The site creation registry is stricter when no resulting native ID was captured.

`operation.lock` excludes concurrent MCP/CLI/login use of one profile. After a hard process kill, verify its recorded PID and associated Chromium are no longer running before removing **only the stale lock file**. Never remove a live lock or blindly erase a pending journal.

Manifest and asset paths must resolve inside the configured workspace, including symlinks. Limits: 2 MB manifests, 20 MB assets, 100 pages, 100 fields/page. Configurations are trusted local input. The generic executor has no arbitrary JavaScript, shell-command or publish action.

## Fixture demo and regression tests

Terminal A:

```sh
npm run fixture
```

Terminal B:

```sh
CARGO_MCP_CONFIG=examples/fixture.config.json npm run cli -- plan examples/demo.manifest.json
CARGO_MCP_CONFIG=examples/fixture.config.json npm run cli -- reconcile examples/demo.manifest.json
CARGO_MCP_CONFIG=examples/fixture.config.json npm run cli -- reconcile examples/demo.manifest.json
```

The persistent fixture editor at `http://127.0.0.1:54189/editor/home` is clearly labelled **NOT Cargo**. The second identical reconcile performs no write actions. It uses real browser clicks, typing and file inputs, but its normalized JSON column field is not a Cargo Columns component.

`npm test` covers merge rules, path confinement, locks, hashing native creation/composition recovery, conflict and identity safeguards, and capability catalog bounds. `npm run test:browser` covers genuine Chromium persistence, no-op repeat, client edits/conflicts/pull, interruption recovery, MCP stdio transport, inspection and native text structure guards. Ordinary tests use local fixtures; they do not create real Cargo sites.

[Live validation evidence](docs/VALIDATION.md) records the separate authenticated acceptance run. [Remaining native adapter work](docs/CALIBRATION.md) describes unsupported authoring work. `npm run cli -- inspect` saves bounded read-only observations/screenshots locally without cookies, storage, script bodies or input values.

Official references: [MCP TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk), [MCP server guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-server.md), [Cargo Columns](https://docs.cargo.site/columns). The implementation uses Playwright directly rather than exposing low-level click/type MCP tools.

## Action inventory and maintenance

[SPEC.md](SPEC.md) defines the implementation contracts; [action-catalog.json](action-catalog.json) lists documented and observed action families with independent evidence and implementation status. [BURNDOWN.md](BURNDOWN.md) is generated from that catalog. `cargo_capabilities` returns a compact summary by default; filter by `area`, `status` or `query`, with bounded pagination and optional details. Discovery does not execute a listed action.

```sh
node scripts/scrape-docs.mjs
node scripts/render-burndown.mjs
```

The crawler follows same-origin public documentation links and saves raw text/indexes only under ignored `.local/documentation/`. It exits nonzero when extraction gaps remain, preserving successful results. The checked-in [source index](docs/SOURCES.json) records the reviewed crawl's URLs, hashes and gaps; update it and catalog evidence after reviewing a fresh crawl. Raw source text is not committed. Conditional controls and unvisited subscription states remain explicit coverage gaps, not claims of exhaustive native support.

Title preconditions preserve the exact native string, including spaces in Cargo's
initial template title. Validation rejects a whitespace-only desired title without
trimming observed or requested values; concurrent whitespace edits remain visible
to reconciliation.

### Remote timing

Readiness uses state observations with bounded backoff; elapsed sleeps are not proof
of success. `remoteTimeoutMs` defaults to 45 seconds. Handoff tools additionally use
a shared `operationTimeoutMs` hard work deadline of 180 seconds, followed by browser
cleanup. Uncertain writes are reconciled, never blindly repeated. See
[handoff timing and recovery](docs/HANDOFF.md#remote-timing-and-recovery) for scope
and configuration bounds.
