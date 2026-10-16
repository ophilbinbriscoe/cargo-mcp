# Native action batches

`cargo_actions_plan`, `cargo_actions_apply` and `cargo_actions_pull` take one local manifest path. The executor opens dedicated Chromium once, handles each supported action locally, verifies independent native readback, and returns counts plus a local report path. It never interprets arbitrary selectors from the caller or enables an action merely because it appears in the catalog.

```json
{
  "version": 1,
  "siteId": "example-site",
  "actions": [
    {
      "key": "about-title",
      "action": "pages.rename",
      "target": { "pageId": "REPLACE_WITH_NATIVE_ID" },
      "expected": "About",
      "value": "About me"
    },
    {
      "key": "about-padding",
      "action": "layout.padding",
      "target": { "pageId": "REPLACE_WITH_NATIVE_ID", "scope": "local" },
      "expected": { "padding": 1.5 },
      "value": { "padding": 2 }
    }
  ]
}
```

The illustrative page ID must be replaced with an observed Cargo ID. Alternatively, `target.pageKey` resolves a completed composition page key or a verified request key from `cargo_create_page` / `cargo_duplicate_page`. Resolution is scoped to the authenticated native site and profile. Reusing a key for different pages across those interfaces is ambiguous and requires an explicit `pageId`; incomplete mappings never supply a fallback. Request `cargo_capabilities` with `{"contract":"pages.rename"}` for one exact typed action schema. Use a read action such as `pages.settings`, `layout.read`, `styles.list` or `code.read` to inspect current state; full results remain in the returned report file. A plan never changes the draft. Read actions omit `expected` and `value`.

For a first write, `expected` states the observed prior value. Different remote content produces a conflict. Once a common baseline exists, it governs subsequent operations: local-only edits write, client-only edits remain preserved, and competing changes conflict. `pull` exports remote-only edits into a new manifest without changing the source or baseline; apply the export to adopt them. Readback and conflict details can contain private content and remain in ignored `.local/reports/`.

Action state is keyed by native site, action and target, independently of the descriptive request key. Each target can appear once per manifest. Keep the managed property set stable for an action: a width-only operation must not later claim ownership of its alignment property. `sites.rename` and `seo.title` share one identity because Cargo exposes the same underlying field. Use one editing interface per field/component; code edits and structured composition otherwise have independent baselines.

An interrupted write records both prior and desired values. Repeating the original request acknowledges a persisted result, retries only a proven prior state, or blocks on an unknown third value. It never blindly advances a baseline over a client edit.

## Current contract shape

- Page operations use `target.pageId` or a managed `target.pageKey`. Layout additionally accepts `scope: local | default`; default scope affects the entire site.
- Layout numeric values use the units displayed by Cargo's own control. Current layout contracts cover width/position, unified padding/inset, horizontal alignment and full-height/vertical alignment. Per-side padding/inset and color controls are separate unfinished work.
- Text style operations use `target.style` with the calibrated built-in IDs `bodycopy`, `h1`, `h2` or `.caption`. Font size, line height and letter spacing are numeric. Variable axes only work where the current font exposes the corresponding native controls; unavailable axes fail.
- Commerce scalar operations require the Commerce setup to exist already. The executor does not initialize commerce, subscribe, connect payment providers or submit an order automatically.
- `code.page_html` and `code.page_css` are explicit source replacement operations through Cargo Code View, protected by source comparisons. Page HTML permits only reordered unique attributes and whitespace between attributes; CSS remains exact. They are escape hatches, not an HTML-to-native-layout converter. Preserve native Cargo elements when ordinary editor editability is required; source that Cargo normalizes unexpectedly fails readback verification.

The checked-in catalog is the authority for which scopes have passed native acceptance. Executable contracts undergoing calibration remain marked in progress until their live proof is recorded.

## Durable execution

For longer apply manifests, use `cargo_job_start` with `operation: "actions-apply"`, a stable `requestKey`, and the manifest path. The worker snapshots validated input, runs outside the MCP server process, and records progress locally. `cargo_job_status` reads a compact status; `cargo_job_cancel` requests a stop after the current action has completed and saved its checkpoint. `cargo_job_resume` uses the original snapshot and retains existing reconciliation baselines.

Cancellation never interrupts an individual native save halfway through. A hard-killed worker is reported interrupted; stale browser locks require inspection and are never automatically removed. Reusing a job request key with different content is rejected. Start a new job key for a new revision.

## Current authorization boundary

The user excluded workflows requiring genuine personal/payment information or binding agreements. Such setup is not part of live acceptance: no paid subscription, payment-provider enrollment, domain purchase, real order or customer message is used. Available private draft editing continues independently. These catalog entries remain unfinished until their required surface can be implemented and validated within that boundary; documentation alone does not make a UI executor complete.

## Native source-backed components

The executor edits native Code View source through the editor UI for typed rich text, image replacement/sizing, Column widths/mobile settings, clocks, marquees and galleries. It parses a detached source document, changes only its declared fields, verifies neighboring source and reloads independently. It never rewrites a live editor DOM behind Cargo’s save mechanism. Unsupported source shapes stop the operation.

`columns.widths` accepts `{ "spans": [4, 8] }` on the twelve-unit grid. `columns.reset_widths` uses `{ "spans": [null, null] }` for two automatic columns, sharing the widths baseline. Counts must match existing columns. `columns.mobile_stack` accepts `{ "stack": true, "hideEmpty": true }`.

Gallery create/reorder values accept `assetKeys` as an alternative to observed `assetIds`. Keys resolve inside the executor against the verified page-local upload registry, preserving order and rejecting duplicate resolved hashes. Library-only image uploads use `placement: "library"` and a page-only target. Grid creation, grid/columnized/slideshow type changes and item ordering have native acceptance; see the catalog for the exact verified scopes.

Dashboard and editor navigation use bounded readiness waits and a read-only retry. Expired authentication stops with a dedicated-profile login message. Mutations never gain an unconditional retry; unknown outcomes retain their journal and require readback.

## Native navigation and image classes

`links.destinations` reads the editor's native Page/Set destination menu from a nonempty text Column. `links.page` takes `{ "link": { "href": "observed-native-slug", "newTab": false, "navigation": "page" } }`; the executor validates that slug against the observed menu and preserves Cargo's `rel="history"` navigation semantics. External, email, page and removal actions share the same link baseline. This scope changes an entire uniform Column link, not an arbitrary text-range selection.

`images.html_class` targets a unique native `assetId` on a page and takes `{ "classes": ["example-class"] }`. It works across arbitrary native layouts, preserves Cargo's reserved `zoomable` class and other source, and refuses duplicate occurrences of the target hash. The class names carry no project-specific meaning.

`pinning.position` changes an already pinned page between `"top"` and `"bottom"`; enabling pinning remains a separate explicit action.

## Font presets

Create a native custom style with `cargo_create_style` using `{ "requestKey": "display", "name": "Display" }`. The generated selector is captured before independent verification; repeating the same request reuses that style and preserves later edits. `cargo_duplicate_style` additionally takes an observed `sourceStyleId`. Unknown submission outcomes without a captured identity block rather than adopting a same-named style or making another copy.

`styleKey: "display"` can replace `style` in typography targets and `styleId` in font targets. It can also replace `style` in a `text.style_apply` value. Keys resolve against verified style creation records for the current native site/profile. This avoids copying generated selectors between calls and preserves keys in supported pull exports. Direct selectors remain available for observed pre-existing styles. Use `cargo_capabilities` for the exact typed contract and verified scope.

`fonts.list` targets `{ "styleId": "bodycopy" }` (or another observed text-style
ID) and stores available variants plus the current selection in the local
report. Font IDs derive from the observed font definition, excluding preview
geometry. Variants appearing in multiple picker categories are deduplicated.

`fonts.select` uses the same target with `{ "fontId": "font-…" }` for both
observed `expected` and desired `value`. It selects a complete font preset,
including its weight/variation definition, and verifies that unrelated size,
line height and tracking survive. A current custom or unsupported variable-axis
setting blocks switching; it is not silently treated as the original preset.
Font registration is a separate capability from selection and file storage.

Known post-save preservation failures are latched in the pending journal. A later matching target value cannot acknowledge them automatically; inspect the saved report and neighboring content first. This differs from a timeout where an independently read desired state can establish a safe recovery.


## Slideshow settings

`galleries.slideshow` targets a page and Column containing one slideshow. An explicit `componentId` selects a direct component with 1–12 slots on a multi-component page; unnamed legacy targets require one direct two-column layout. Both `expected` and `value` use the same nonempty subset of these fields:

| Field | Values | Native default |
|---|---|---|
| `transition` | `"fade"`, `"slide"` | `"slide"` |
| `speed` | 0–60 seconds | 0.8 |
| `navigation` | `"none"`, `"single-advance"`, `"cursor-zones"`, `"buttons"` | `"buttons"` |
| `captions` | Boolean | `true` |
| `autoplay` | Boolean | `true` |
| `delay` | 0–3600 seconds | 3 |
| `pauseOnHover` | Boolean | `false` |

Only the requested settings are owned. Image identities, captions, other gallery settings and surrounding source are independently checked after saving. Gallery type changes are a separate action; selecting settings does not silently convert a gallery.


Tree moves collapse unrelated expanded Sets before measuring drag endpoints. In Cargo,
a drop below an expanded Set header inserts inside that Set; a collapsed sibling
anchor avoids that ambiguity. Source/destination ancestors remain open, and the
executor still requires both endpoints to fit in the visible tree viewport.
Appending after a Set that currently contains the moving item is rejected before
submission: explicitly move the item before a sibling outside that ancestor, then
perform the requested append. Each move retains normal journal and preservation
checks. Editor expansion state is view state, not authored page hierarchy.


`code.page_html` retains raw observed source in reports and baselines. Comparison
normalizes only attribute order and separating whitespace in well-formed opening
tags with unique attributes. Attribute names, values and quoting, element/text
order, comments, raw-text content and closing tags remain exact. Duplicate or
malformed attributes are not normalized. Declarations are conservative barriers.
The same rule applies to initial expectations, pending-save recovery, three-way
comparison, fresh preconditions and independent readback. Existing preservation
failure latches are unaffected; this is not general HTML canonicalization.

`publishing.preview` selects the native Preview Draft button, including the observed
macOS keyboard-shortcut suffix in its accessible name, and verifies that the target
page is no longer in editing mode. `mobile.preview` selects the editor simulation;
it does not change the browser viewport used by Draft Preview. Responsive acceptance
captures must set the dedicated browser's actual viewport separately.

Native design controls can update the same CSS source managed by `code.site_css`.
For example, changing native page padding changes `.page-content` in site CSS.
A subsequent whole-source edit correctly conflicts if both its desired source and
that remote CSS changed since the last baseline. Review/export the native change,
explicitly adopt it, then build the next CSS revision from that source. Do not clear
the journal or ignore CSS whitespace to force the older stylesheet through.
The same boundary applies to HTML: the native image-zoom switch can add/remove
Cargo's reserved `zoomable` media class. A whole-page HTML manifest must retain the
reviewed native state before further source changes. Arbitrary class differences
are not silently ignored by the page-source comparator.

### Reviewed interrupted-save resolution

`cargo_actions_resolve({manifest, reason})` adopts an explicitly reviewed native
outcome into the local baseline with **zero browser writes**. Use the existing
action manifest format: `expected` must exactly equal the interrupted operation's
original desired value, and `value` must be the complete reviewed current value.
A nonempty reason records what was checked and why the outcome is acceptable.
Export/read the remote state and compare neighboring content before requesting it.

Resolution requires an existing pending journal, two matching fresh native reads,
and exact reviewed values (including HTML attribute order and whitespace). It
records the prior pending state, observed value and reason in the report and a
receipt in the local registry. Repeating the same resolved manifest is a no-op;
remote drift still blocks it. Known preservation-failure latches cannot be cleared
by this operation. Normal retries retain their original strict recovery rules.
This operation is explicit local reconciliation, not a force-save, automatic
normalization policy, or permission to overwrite native edits.

`marquee.settings` accepts a nonempty, stable subset of `direction` (currently
`"horizontal"`), `height` (CSS length), `interactive` (boolean), and `speed` (signed
number). Speed uses Cargo's native units: negative moves left, positive right,
zero stops movement, and an absent speed attribute reads as the native default
`-10`. The contract bounds speed to -100…100; that is an executor limit, not a claim
about Cargo's maximum. Native UI calibration confirmed -10 → -2 → -10 and its
saved-source representation; MCP writes, restoration and zero-write repeats passed.

Speed-only edits preserve rich content, links, media, custom attributes, other
settings and neighboring Columns. Existing plain-text content edits retain speed.
Rich-content authoring remains outside `marquee.content`'s plain-text contract.
Keep a target's managed settings subset stable across recurring manifests, and
review/adopt source changes if also managing that page through whole-source HTML.
