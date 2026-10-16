# Native fonts

The native font picker is accessible through Text Styles → selected text style → font preview. `fonts.list` returns its observed variants in a local action report. `fonts.select` selects a supplied native `fontId` for `target.styleId`; it uses the ordinary picker and verifies an independent reload. It preserves font size, line height and letter spacing.

[Managed custom styles](NATIVE-STYLES.md) can also be addressed through `target.styleKey`. Cargo's observed reset of nonzero letter spacing to zero is repaired deterministically only after checking the selected font and unchanged size/line height. The repair is independently verified and counted as an additional write. Other drift or uncertain post-selection verification remains latched for inspection.

Font identity includes family, display name, source and font-definition CSS. Cargo's `data-selector` alone is insufficient: several variable presets share it. Preview dimensions, sprite positioning and active styling are excluded. Custom font identity also includes the rendered preview's `@font-face` source, so replacing a font with the same display name changes its identity.

Font selection owns the complete preset, including font weight and variation axes. A currently customized or unsupported variation-axis configuration blocks selection instead of silently replacing it. Use explicit typography actions to restore a preset before switching. Other typography controls remain independently managed.

## WOFF registration

`cargo_fonts_import` uses a package-local manifest:

```json
{
  "version": 1,
  "siteId": "example",
  "fonts": [{"key": "display", "path": "assets/display.woff", "styleId": "bodycopy"}]
}
```

The importer parses bounded WOFF1 Unicode name metadata, rejects duplicate names, snapshots bytes for durable jobs/workflows, and stages the native Add Fonts preview. It journals before pressing OK and captures the native font identity before independent verification. Registration preserves the selected text style; font selection is a separate action.

A verified record binds the custom font's rendered native `@font-face` to its generated Cargo Files URL and the exact local byte hash. Reusing a key verifies that identity without another upload. A captured interrupted result can recover without resubmission; an uncertain submission with no captured identity blocks. Client replacements and removed fonts are not silently recreated.

Only WOFF1 import is implemented. Cargo also documents WOFF2, but its compressed metadata needs a separate supported parser. The observed wizard ignored the synthetic TTF fixture, although ordinary Files upload accepted it. Embeds and third-party font subscriptions are outside this import contract.

## Evidence and current acceptance

- Actual MCP font inventory read completed with zero writes.
- Original synthetic WOFF registration through native Add Fonts succeeded and left the current font unchanged. The generated font contains original test glyph geometry, not a client or licensed font.
- Actual MCP selection, repeat, restoration and restoration repeat completed with 1/0/1/0 writes. Original Diatype and font size 1.1, line height 1.2, letter spacing 0 were restored.
- After the first selection, the active marker populated asynchronously. Readiness now waits for an attached active variant before checking uniqueness.
- Source CSS was observed through the font preview iframe's ordinary stylesheet rules; no private API or document mutation is used for that read.
- Actual MCP WOFF import and repeated import completed with 1/0 writes. The native font-face source, generated Files URL and exact source bytes were verified after an independent reload. Selection by the verified fontKey then completed with 1/0/1/0 writes, including restoration of the original font.

The durable proof is `.local/reports/font-import-native-proof.json`. Registration report `f5698d3d-91ad-4800-9226-55370cf50d73.fonts.json` includes the captured font/source identity; selection and restoration reports are linked from the proof.

Earlier calibration evidence: `.local/ui-audit/font-source.json`, `.local/ui-audit/font-after-registration.json`, `.local/reports/font-select-proof.json` and the initial selection report `9f38c2fb-ad4f-4131-a661-0846e6715bad.actions.json`.

## Package-local workflow example

`examples/font-workflow.json` registers the original synthetic fixture and reads the resulting native font inventory in one call. It does not assume a site's current font identity. The fixture has only space and an original rectangular A glyph; use it for calibration, not production typography.

A later `fonts.select` action can use `value: {"fontKey":"original-fixture"}`. The executor resolves that verified key locally, so no agent has to copy a generated ID. Provide the actual previous `fontId` (or a verified previous `fontKey`) as the first-write `expected` value; subsequent runs use the saved three-way baseline. Pull exports preserve a `fontKey` when it still represents the unchanged desired font and export the observed native ID when a client chose something else.


Cargo may normalize the uploaded font's display name and family. Registration
matches the exact uploaded filename in the native custom-font source, waits for
stable inventory hydration, and captures Cargo's resulting identity and label.
Verification still compares the captured source, font-face definition and exact
file bytes; a same-name font or a duplicate matching source is not accepted.
Unknown submissions remain blocked until explicitly reviewed.
