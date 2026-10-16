# Remaining native Cargo adapter work

Native site/page/Set creation, narrow text reconciliation, image upload/insertion and scoped editor settings are implemented and live validated. [BURNDOWN.md](../BURNDOWN.md) is the current per-action status source. See [VALIDATION.md](VALIDATION.md) for the exact proof. The generic Cargo configuration remains an uncalibrated scaffold; changing selectors or its `calibrated` flag does not implement the missing editor semantics.

## Implemented contracts

- `src/native-sites.mjs` creates a private Blank-template site through Cargo's UI, records its generated identity under a stable request key, verifies it after reload, and reuses it without another creation. Account identity is checked. An ambiguous creation without a captured identity blocks rather than guessing.
- `src/native-text.mjs` reads and edits plain text in explicitly targeted existing native pages containing one two-column set. It validates column order and text-only target structure, preserves neighboring content, and verifies persistence through an independent editor load and reload.
- `src/compose.mjs` creates managed native pages with initial titles and default two-column plain-text layouts, with generated-ID mapping, phase checkpoints and three-way text reconciliation. Its pull/export operation passed deterministic tests and a live MCP export/adoption/no-op sequence.
- The shared engine provides three-way field comparison, conflict detection, remote-only edit preservation, deterministic pull/adoption, checkpoints and bounded MCP results.

The original native text proof used a manually assembled component. The later composition proof automated page and Columns creation in one MCP call. Subsequent increments added native Sets, page/Set movement and renaming, image placement and typed settings. Arbitrary component trees remain unsupported.

## Remaining engineering

1. **Page and Set lifecycle.** Creation, duplication, renaming and visible-endpoint movement are implemented. Remaining lifecycle operations and moving between non-simultaneously-visible endpoints need further work. Recovery must correlate the requested operation with a captured identity; a new dashboard item alone is insufficient evidence.
2. **Nested structure.** Generic actions now create and address multiple direct native Columns components through explicit saved IDs, with 1–12 slots and neighboring-source preservation. The original composer retains its separate two-column ownership model. Nested components, general component reordering and arbitrary structure round trips remain unfinished; the fixture's flat JSON columns field does not prove those native semantics.
3. **Rich text.** The original plain-text adapter still rejects rich targets. Separate typed rich-text actions now support paragraphs, marks, lists, alignment, named styles and links within their documented Column scope. Nested or mixed unsupported structures remain rejected.
4. **Media.** Native upload/import now captures source digests and Cargo hashes, verifies independent reloads and preserves client replacements. Unknown upload outcomes without captured IDs block retries. Metadata/replacement coverage is recorded separately in the catalog. Arbitrary gallery/media structure and reverse-importing unknown remote assets remain work. Transformed CDN bytes cannot be assumed to equal the source digest.
5. **Editor states.** Add bounded handling for further menus, frames, selection states and upload/save transitions as each operation is implemented. The existing text path uses trusted editing events and independent persistence checks; selector changes must fail closed.
6. **Unknown content.** Preserve unmanaged pages and widgets. Reject unsupported structural drift rather than replacing a whole page with HTML. Existing Code View workflows preserve native element structures and verify independent reload. Expanding their scope requires explicit identity and preservation rules.
7. **Concurrency.** Profile locks prevent concurrent local operations, and pre-write reads detect intervening changes. Cargo's UI does not provide an atomic compare-and-swap transaction, so simultaneous edits from another browser remain a boundary. Durable cancellable workers and ordered workflow snapshots are implemented; they do not remove the cross-browser concurrency boundary.

Use `npm run login` with the dedicated profile, then `npm run cli -- inspect` for bounded read-only UI observations and screenshots. Observation artifacts remain local; do not export authentication storage or commit private content. The Cargo dashboard inventory currently expects Cargo-generated subdomains; custom-domain dashboard semantics need separate calibration. Its readiness checks rely on observed dashboard controls and site/empty-state markers, not an undocumented API.

## Acceptance gates for each additional native operation

- Execute the supported workflow in one MCP batch and verify persistence and ordinary native editor semantics after reload.
- Repeat the same request with zero writes, uploads or creations.
- Preserve a manual client change on repeated sync; a subsequent conflicting local change must remain blocked until resolved or adopted.
- Exercise interruption before and after saving, including uncertain creation/upload outcomes, without duplicates or silent loss.
- Preserve neighboring content and unsupported widgets; reject unsupported structure explicitly.
- Return only a bounded summary and local evidence paths. Deterministic browser code handles the steps without an agent between actions.

The current result is an expanding native authoring MCP with deterministic batches. Full Cargo feature coverage is still incomplete. No genuine personal/payment information, binding enrollment, purchase or public publication is used for calibration.
