# Native Columns and explicit component identity

Generic typed actions can address multiple independent Cargo Columns components on a page. They do not require `cargo_compose` or its two-column page structure.

With a configured private native target and `siteId: "example-site"`, the [generic example](../examples/components.actions.json) creates two independent components and their editable text:

```sh
npm run cli -- create-page component-example "Component example"
npm run cli -- actions-apply examples/components.actions.json
```

`pageKey: "component-example"` resolves the first command's verified request key. No generated page ID needs to be copied between calls. Repeating the same creation request reuses its page; repeating the same actions preserves the existing content according to their baselines. The same resolver supports verified duplicated pages. Keys that identify different pages across creation interfaces are rejected as ambiguous.

Use `cargo_create_page` for a blank native page, then submit a `cargo_actions_apply` manifest. For example, replacing the illustrative page ID with a real private-page ID:

```json
{
  "version": 1,
  "siteId": "demo",
  "actions": [
    {
      "key": "add-columns",
      "action": "columns.create",
      "target": {"pageId": "A1234567890", "componentId": "intro-columns"},
      "expected": null,
      "value": {"count": 3, "gutter": 2}
    },
    {
      "key": "inventory",
      "action": "columns.list",
      "target": {"pageId": "A1234567890"}
    }
  ]
}
```

`columns.create` appends a real native `<column-set>` containing 1–12 empty native `<column-unit>` elements. Its caller-selected `componentId` is the component's standard saved HTML `id`, retained by Cargo. Creation preserves preceding content and existing components. It never replaces an existing component. Change an existing layout through `columns.count`, `columns.gutter`, `columns.widths`, `columns.reset_widths` or `columns.mobile_stack`, rather than changing the creation parameters.

`columns.list` writes a bounded inventory into the ordinary local action report: component ID, direct/nested location, slot count, gutter, ordered slots and whether the component is safely addressable. Missing, duplicate, unsafe or nested identities are not silently repaired. Native IDs remain caller-visible inputs, not positions inferred by an agent from screenshots.

An explicit content target has this form:

```json
{"pageId": "A1234567890", "componentId": "intro-columns", "slot": "2"}
```

The shared target supports slots `"0"` through `"11"` for rich text, formatting, links, galleries, slideshow and Clock/Marquee actions. Consult `cargo_capabilities` and the burndown for each action's actual verified scope. Column layout actions use the same target without `slot`. Existing unnamed targets retain their prior restrictions; they never guess between sibling components. When a sole component already has a safe ID, the engine migrates legacy addressing to that same identity while retaining its conflict baseline.

## Preservation and editing behavior

The adapter reads supported Cargo Code View, isolates the selected native component and patches only typed native structure. It writes through Cargo's ordinary Code View UI and independently reloads. The live DOM is not mutated directly. Every operation checks selected component structure and preserves neighboring page content. New components additionally verify ordinary native Columns controls and editable native Column units.

Source-boundary ambiguity, duplicate IDs, nested Columns, unsupported structures and more than 100 inventoried components fail closed. Saved-source operations are bounded to 100 KB. Explicit targets currently support direct page-level components with contiguous native slots; nested or arbitrary descendant targeting is not implemented. Rich text has its own documented representable-content limits.

Removing nonempty trailing Columns is refused. Client changes still use the shared three-way merge, conflict, pull and journal behavior. Writes whose preservation check fails are latched for inspection instead of being acknowledged on a later retry simply because one value matches.

Recurring `cargo_compose` workflows still own one two-column layout. A workflow cannot add components or bypass its reserved slots with an explicit `componentId` on a composition-owned page. Use standalone native pages and action manifests for generic component authoring.

## Native evidence

On a synthetic private page containing an existing native two-column component and surrounding paragraphs, actual MCP `columns.create` appended a separate three-column component, retained its ID and ordinary native editor controls, and preserved the existing source. First invocation performed one browser write; the identical repeat performed zero. `columns.list` reported both independently addressable components with zero writes. A rich-text edit to slot `"2"` of the added component passed independent reload verification and repeated with zero writes.

Local fixture tests additionally exercise multiple components, three-column slots, explicit width updates, duplicate/missing IDs, ambiguous source boundaries, neighbor-change integrity failures and legacy shared-link baseline migration. Actual MCP explicit-target count/gutter changes passed write/repeat/restore/repeat with 2/0/2/0 browser writes, and explicit widths passed 1/0/1/0. Each retained the other component and surrounding source. Fixture coverage remains distinct from native acceptance.

A separate actual MCP background workflow uploaded two original images and appended a third independent component containing a slideshow, marquee and clock. Initial execution made six browser writes; the complete repeat made zero. A read-only dashboard timeout interrupted the first repeat attempt; resuming its saved job succeeded without additional writes. Component-targeted slideshow settings passed change/no-op and restoration/no-op. Code View's rendered HTML syntax can open a tag popover when clicked; the writer now focuses its native text input, which resolved the observed restoration blocker. The pending journal was retained throughout. Evidence: `.local/reports/component-content-proof.json`.

Action checkpoint identities ignore target field order, including order changes caused by resolving `pageKey`. Historical field-order variants and prior aliases migrate to the same baseline. Divergent historical baselines block execution; they are never silently merged or replaced. Regression coverage includes every three-field ordering, page-key/native-ID equivalence and duplicate resolved ownership.

## Images with explicit component targets

The media importer accepts `{pageId, componentId, slot}` (or `pageKey`) for insertion into an empty native Column. Upload-only `placement: "library"` continues to take only a page reference. Image replacement and size actions accept the same explicit slot target; replacement can use a verified local `assetKey`. Image metadata actions continue to use a unique page-local asset hash.

The importer migrates existing ownership only when a sole two-column native component makes the legacy identity unambiguous. Unresolved legacy ownership on a page with multiple components blocks new imports instead of silently assigning an old image to another target. Reusing an image key still requires identical source bytes, target and placement. Global asset-hash occurrences are checked before adding an asset-based action alias, even when a single component is selected.

Actual MCP multi-component acceptance passed two image uploads plus one native insertion (3 browser writes), repeat0, size change/repeat/restore/repeat1/0/1/0, and asset-key replacement/repeat/restore/repeat1/0/1/0. The original asset and100% size were restored. Independent reload guards retained neighboring components and unrelated image properties. Isolated Chromium fixtures and ownership/journal tests additionally cover caption/ALT preservation, ambiguous identities, legacy migration, key/direct-page equivalence and client replacements.
