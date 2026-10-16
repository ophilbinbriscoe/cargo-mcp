# Native custom text styles

`cargo_create_style` creates a native Cargo text style through Text Styles → New Style. Input is `{requestKey, name}`. `cargo_duplicate_style` uses the observed Text Styles → More → Duplicate flow and takes `{requestKey, name, sourceStyleId}`. These tools create ordinary native styles, not generated design-system packages.

Both return the captured native selector and a compact local report path. A request key is immutable and scoped to the authenticated native site and isolated profile. Repeating a verified request returns the same style without recreating or resetting it. Changes to a requested name or duplicate source conflict. If a later client rename changes the native selector, the tool refuses to guess a replacement.

The local journal is saved before the final native OK submission and captures the selected new style ID before verification. An interrupted submission without a captured ID blocks: the importer never adopts a same-named style or guesses from inventory differences. Captured outcomes can be verified after restart. Preservation failures remain latched for explicit inspection.

Independent reload verifies the new native style's presence, old style identities/names and unchanged unrelated stylesheet rules. Duplication additionally compares the source style's saved rules with the new style after normalizing only the selector identity and Cargo’s observed `--text-style` display-name metadata. The new native row must display the requested name. Unsupported or extra changes fail closed rather than treating a merely present style as success.

## Referencing a managed style

Use the creation request key as `styleKey` in supported action targets:

```json
{"action":"styles.edit","target":{"styleKey":"display"},"value":{"fontSize":2}}
```

`fonts.list` and `fonts.select` accept the same target reference. `text.style_apply` accepts `{"styleKey":"display"}` as its value or expected precondition, while retaining its normal page/component/slot target. The executor resolves the native selector locally before mutations; native IDs and managed keys cannot create separate ownership baselines. Pull retains a key while it still names the unchanged desired value, and exports an actual observed style when a client changes it.

Direct native selectors remain supported: built-ins `bodycopy`, `h1`, `h2`, or validated custom class selectors such as `.display`. Missing, incomplete, other-site or other-profile managed mappings are rejected before writes. Each action still requires the normal observed initial precondition when adopting different existing content.

## Native font selection and tracking

Cargo was observed resetting nonzero letter spacing to zero when changing a font on a custom style. `fonts.select` preserves the previously captured tracking through a native input update only if the requested font is selected, font size and line height are unchanged, and letter spacing is exactly the observed zero reset. It rechecks those conditions immediately before the repair and independently reloads again afterward. Any other typography drift, uncertain repair, or failed preservation check remains blocked. The repair counts as an additional browser write; unchanged repeats perform no writes.

This deterministic preservation is part of the local browser engine. It does not require an agent to inspect or intervene between font and tracking changes.

## Evidence and limits

Native creation passed an actual MCP create/repeat cycle with1/0 browser writes on a private synthetic style. All form controls, menus and generated selectors were observed in Cargo. The creation source and fixtures are generic and independent of any client website. Creation/recovery tests cover pre-submit failure, unknown submission, captured-ID recovery, stable reuse, scope isolation and integrity latches. The custom typography, imported-font selection and native rich-text style application batch passed change/repeat/restore/repeat with3/0/3/0 browser writes after calibration. All original typography, font and text style were restored. Duplication submitted once and captured its native copy; its first strict comparison identified only the expected display-name metadata difference. That normalization was independently verified without writes before acknowledging the calibration checkpoint. Final duplicate replay evidence is recorded in the burndown.

During calibration, the initial unhandled tracking reset was correctly latched. The original font and exact pre-font typography were restored and independently verified before the local calibration journal was explicitly acknowledged. That recorded repair was a development recovery, not an automatic retry behavior or permission to erase integrity failures in normal operation.
