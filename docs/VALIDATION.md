# Authenticated Cargo validation

Validated 2026-10-15 using the user-authorized dummy account in a dedicated Chrome for Testing profile. No credentials or account address belong in this document. No publish, payment or domain actions were used.

## Native site creation

An actual MCP stdio client invoked `cargo_create_site` with a stable request key. Cargo created native site `3752632`, Cargo subdomain `1017302`, title **Blank Template copy 2**. Reloaded dashboard inventory contained **one site**, with the private indicator. The template-derived title does not indicate two created dashboard sites.

Observed editor URL: `https://1017302.cargo.site/edit/L3482832595`.

A second actual MCP call with the same key returned the same identity with **zero creation writes**, and dashboard site count remained one. Native ID/account checks and interrupted-creation behavior also have deterministic regression tests; tests do not create live sites automatically.

Ignored local evidence:

- Creation: `.local/reports/67cbf91c-4f4c-4732-8c1f-2f7531cdc54f.json`
- Reuse: `.local/reports/2f115061-ecdc-407a-8e29-cbd0afd618d6.json`
- Identity registry: `.local/native/cargo-sites.json`

## Native text round trip

A native Columns component was inserted through Cargo's Add → Columns UI during calibration. Its native `column-set` and two `column-unit` slots survived reload. This manual preparation is distinct from supported automatic Columns creation.

Actual MCP calls then exercised the built-in native text adapter on the left column:

| Call | Verified result | Tool text bytes |
|---|---|---:|
| Adopt existing text | Common baseline established, no write | 259 |
| Apply local text revision | One native write, independent editor readback and reload verified | 259 |
| Repeat same manifest | No writes | 259 |
| Reconcile after a separate client-style UI edit | Client text preserved | 259 |
| Repeat preservation | Still no writes | 259 |
| Conflicting local revision | Conflict, no writes | 266 |
| Pull remote-only edit | New local manifest exported without editor/source mutation | 360 |
| Adopt exported manifest | Baseline advanced, no writes | 259 |
| Final guard check and restore | Two verified writes; client proof text restored | 259 each |
| Final repeat after guard check | No writes | 259 |

Full run summaries and per-call report paths are retained locally in `.local/reports/native-roundtrip-summary.json`. Native page ID and selection/structure checks protect the target; the neighboring column remains untouched. Rich-text/embedded content is intentionally rejected.

## Calibration evidence that is not a supported feature

Initial Images & Files inspection exposed a real upload input. The later media increment implemented source digest → captured native hash mapping, upload persistence, native drag insertion, independent reload and no-op retry. Replacement and metadata each require their own acceptance; upload alone does not prove a complete media round trip.

The test draft contains only independent calibration/proof content.

## Native page composition increment

A real MCP `cargo_compose` call created a page with initial title, inserted a native two-column layout, populated both plain-text fields and verified persistence. The call reported one created page, two text updates and five browser mutations (creation, naming, insertion and two text edits). The same manifest immediately repeated with zero browser writes. Tool responses were 196 bytes.

A separate editor transaction then changed the managed left text. Two repeated composition calls preserved that client text with zero writes. A subsequent conflicting local revision reported one conflict and zero writes (202-byte result). Explicit adoption of the client's text advanced the baseline without writing. The neighboring right column remained unchanged.

Local evidence:

- Creation/composition: `.local/reports/d6334063-4b34-4628-ac04-7d23253b591c.json`
- No-op repeat: `.local/reports/9e17f948-9c36-4a45-8c8b-c7193f3b2b6e.json`
- Full sequence: `.local/reports/compose-proof-summary.json`
- Current proof input: `.local/compose-proof.json`
- Native page identities and recovery checkpoints: `.local/compose/`

A separate live MCP acceptance run verified `cargo_compose_pull`: a client-style edit exported into a new manifest (206-byte response), the source remained byte-for-byte unchanged, and adopting the export performed zero browser writes. Restoring the proof manifest performed one write; the final repeat performed none. Evidence: `.local/reports/root-compose-pull-validation.json`. Creation, title, Columns and text interruption recovery are tested with a deterministic driver; normal tests never create live pages.

The older manually prepared calibration page is retained, alongside the original home proof and the new composed page. No publishing, deletion, payment or invitation action was taken. Separately, the user explicitly approved entering private Commerce setup through Continue for UI inventory; this was manual calibration, not an implemented MCP commerce action.

## Native action and tree batches

The action executor adds stored three-way baselines, exact initial preconditions, fresh pre-write comparisons, independent reload checks, pending-write recovery and local pull exports. Unit tests cover remote preservation, conflicting edits, interruption, preflight rejection, shared site-setting aliases and cancellation between committed actions.

Separate actual MCP runs verified page rename, tags, Hide Page, index visibility, local width/padding/inset/alignment/full-height, Bodycopy font size and Diatype weight. Each tested revision was followed by a zero-write repeat and restoration. Additional global control tests cover spelling, border width, rule height and image zoom. Scopes are intentionally narrower than every possible value/property in a menu.

Tree acceptance verified generated-ID Set creation and page duplication with stable-key zero-write reuse, existing Set rename, moving a page to root and into a Set, nesting a Set with its child, and restoring it to root. Every placement checks unaffected neighboring rows and descendants. Native small-tree acceptance is supplemented by a virtualized nested-tree Chromium fixture test.

Ignored evidence is in `.local/reports/*actions.json`, `actions-live-validation-*.json`, `tree-proof-summary.json` and `tree-movement-proof-summary.json`. Action summaries measured a few hundred bytes; full source/readback stays local. Stack mutations remain gated after unsuccessful calibration, rather than being advertised as verified.

Durable job regression includes an actual MCP server disconnect/restart with a Chromium fixture batch continuing in its detached worker, stable-key deduplication, cancellation, and snapshot-based resume after the original manifest changed. Ordinary tests do not create live Cargo sites.

## Native media and staged workflows

Actual MCP media import uploaded one synthetic SVG and inserted it into an empty native Column. Repeat reported zero uploads, insertions or writes; responses measured 195 bytes. Neighboring content and native media identity were verified after independent reload. Local interruption tests cover captured/uncaptured uploads and uncertain insertion without duplicate retries. Evidence: `.local/reports/media-proof-summary.json`.

Reserved media slots allow subsequent composition text updates without flattening images. Chromium tests reject rich content in text-owned slots and retain captions in reserved image slots. Workflow unit tests verify complete preflight, immutable JSON/image snapshots, stable page-key references, stage ordering and stopping before later stages on conflicts or preserved client edits. Complete native staged assembly also passed; the live results below cover creation, upload/insertion, metadata and zero-write repeat.

Read-only MCP acceptance also passed site inventory/open/link, hashed account identity,
draft status, text-style inventory, page open/direct URL/settings, layout values,
all four page/site HTML/CSS Code View readers, and mobile viewport selection.
Draft preview still needs calibration of its toolbar/menu behavior. Evidence:
`.local/reports/read-action-proof-*.json`.

`code.page_html` passed exact-source write/repeat/restore/repeat using a native Column text edit. All page/site CSS/HTML scopes are now verified through their respective save paths. Image ALT and caption edits passed native write/repeat/restoration. The unreliable size scrubber was replaced with the semantic Code View implementation described below.

All four explicit Code View scopes now passed write/no-op/restore/no-op. HTML uses Update; CSS autosaves without a synthetic Tab key (which inserts indentation). The pending CSS checkpoint was recovered after restoring the known test-induced trailing tab. Full native workflow acceptance also passed creation→upload/insertion→tags/ALT and a zero-write repeat, using managed page and asset keys.

Native Column count (2→3→2), gutter (1→2→1), local border width and shadow offset passed write/no-op/restore/no-op through the MCP action executor. Retained Column content is checked independently; shrinking through nonempty columns is rejected. Width ratios, equal-width reset and mobile stacking have detached-source preservation tests and typed contracts; their native acceptance is still pending.

Composition now also reserves typed clock/marquee slots. Ownership is immutable, cannot overlap text/media ownership, and is checked before any workflow mutations. Widget contracts currently have local source/neighbor tests; native acceptance is pending.

The image replacement/sizing proof is complete: native change and repeat, restoration, and final zero-write repeat all passed. Replacement retains attributes, caption and neighboring source; size aliases normalize to Column ownership and only adopt legacy hash ownership when that hash is unique. The earlier scrubber-only implementation remains superseded by the saved-source patch.

Clock and marquee creation also passed a two-stage background workflow. The initial run made five logical writes (page, name, Columns, clock, marquee); the corrected repeat made zero. Native marquee runtime clones are not saved content, so composition reads Code View when validating reserved widgets. A Chromium regression exercises that distinction. Clock timezone/format and marquee content then passed native change/repeat/restore/repeat. Marquee settings restoration remains journaled pending readiness recovery.

Marquee settings recovery completed after bounded dashboard readiness: the pending write was acknowledged with `recovered:1` and zero browser writes, followed by a zero-write repeat, one restoration write and a final zero-write repeat. The dedicated dummy-account session was restored separately; no credential was stored in source or examples.

Native rich list/alignment/named-style acceptance passed 3/0/3/0 logical writes for change/repeat/restore/repeat, with 219-byte summaries. The gallery workflow also passed upload-only media and native grid creation, journal recovery and no-op repeat. Grid↔columnized changes plus item reordering passed 2/0/2/0 writes after restoring the original grid and order. Generated gallery slots are validated and normalized; all other image attributes/captions and neighboring source remain protected. Evidence: `.local/reports/rich-style-proof.json`, `gallery-live-proof.json`, and `gallery-final-restore.json`.

The package was copied to a separate temporary directory without the site repository, platform kits, `.local` state or configuration. `npm ci --offline --ignore-scripts` installed its declared dependencies and all 88 unit tests passed there. Runtime source, examples and tests use generic content and package-local paths. The original synthetic font fixture is generated by `scripts/generate-font-fixture.py`; no project font is used.

Generic native image classes passed write/repeat/restore/repeat1/0/1/0, preserving Cargo's `zoomable` class, image attributes, captions and neighboring source. A Chromium fixture also covers arbitrary nested/multiple-Column placement and rejects duplicate target hashes. Evidence: `.local/reports/image-classes-proof.json`.

Native file-library TXT and original TTF imports passed upload/repeat1/0, with identity captured through the editor's Copy URL command and verified from a fresh editor page. No OS clipboard contents are read. Stable-key byte changes and unknown outcomes block; captured outcomes can recover without another upload. Workflow tests cover immutable file snapshots, ordering and preflight before any stage writes. Evidence: `.local/reports/files-proof.json` and `font-file-proof.json`.

Standalone blank-page creation passed create/name and no-op reuse2/0 without inserting Columns. Pin position passed bottom/repeat/top/repeat1/0/1/0 and its original unpinned mode was restored. Native Page/Set link destinations were read from Cargo's menu; linking and removal passed1/0/1/0, preserving the neighboring Column. Selection propagation waits for the Link button's observed available state before opening the panel. Evidence: `.local/reports/link-native-proof.json` and the generic-page proof reports.

The standalone Chromium run passed 34/35 cases initially; the only failure was an out-of-order expected tool-discovery list after adding `cargo_files_import`. Correcting that assertion and rerunning real MCP transport passed. A separate example preflight now verifies all shipped workflows resolve inside the standalone package. The old demo text and parent-folder assumptions were removed.

Native font inventory and selection passed actual MCP reads and change/no-op/restoration/no-op1/0/1/0. The original font was restored with font size1.1, line height1.2 and tracking0 preserved. Custom font active markers require a bounded hydration wait. Stable variant identities exclude preview geometry and include font-definition CSS. WOFF registration was calibrated through the native Add Fonts input/OK flow without changing the selected style; its public rendered preview supplies a generated freight URL. TTF upload to this wizard was ignored, despite TTF being accepted by the generic Files library. Durable registration remains pending acceptance. Evidence: `.local/reports/font-select-proof.json`, initial write report `9f38c2fb-ad4f-4131-a661-0846e6715bad.actions.json`, and `.local/ui-audit/font-source.json`.


## Standalone verification and font/slideshow acceptance

A fresh standalone package copy, with no surrounding repository or calibration state, passed all **41 Chromium cases** after the font and slideshow additions. The source package passed **104 unit cases** at that checkpoint. Separate later font and homepage-preservation regressions also passed. These counts record executed checkpoints, not a permanent promise of the suite size.

Actual MCP WOFF registration passed upload/repeat **1/0 writes**, checking the public rendered font source against the exact snapshotted bytes. Selection through a managed font key passed change/repeat/restore/repeat **1/0/1/0**; the original font and independent typography were restored. This supersedes the earlier pending-registration note. Evidence: `.local/reports/font-import-native-proof.json`.

Actual MCP slideshow settings passed change/repeat/restore/repeat **1/0/1/0** for transition, speed, navigation, captions, autoplay, delay and hover pause. Grid-to-slideshow conversion initially exposed Cargo-generated neutral image defaults. Source comparison established those exact defaults before adding narrowly bounded normalization; nondefault size/rotation and caption changes remain rejected. Recovery made no additional write. Restoring the original grid then passed **1/0 writes**, with original settings and image identities retained. Evidence: `.local/reports/slideshow-settings-proof.json`, `slideshow-normalization-proof.json`, and `slideshow-type-proof.json`.

A known post-save preservation failure now remains latched in action, media and font journals. Merely finding the desired target value on retry cannot acknowledge a previously detected neighbor change. This is tested separately from safe timeout recovery.

Independent input-workspace execution passed 29 targeted jobs/workflow/font/file tests. New regressions delete the external input workspace before running the saved image job and all five workflow stages; workers validate and consume only their snapshots. The actual MCP Chromium fixture also passed server restart, cancellation and resume with the new worker input root. Package inventory inspection found no calibration state, local configuration or paths outside the package in its distributable files.

## Independent native components

Generic component creation passed actual MCP write/repeat **1/0**, followed by rich text in a third slot **1/0**, count/gutter change and restoration **2/0/2/0**, and proportional widths change and restoration **1/0/1/0**. Other components and surrounding paragraphs retained their source. Standard saved HTML IDs identify native Columns; the executor does not invent private Cargo component IDs. Evidence: `.local/reports/columns-generic-proof.json` and `columns-generic-content-proof.json`.

A background workflow uploaded two original synthetic images, appended a separate three-column component and created a native slideshow, marquee and clock: **6 writes**, followed by **0 writes** on repeat. A read-only dashboard timeout interrupted the first repeat; resuming its original snapshot completed without mutation. Slideshow settings then passed change/repeat/restoration/repeat **1/0/1/0**. An intercepted Code View Update click exposed the rendered HTML tag popover; focusing CodeMirror's text input removed that failure, with a dedicated regression test. Evidence: `.local/reports/component-content-proof.json`.

Native image import into an identified component passed two uploads plus one insertion, then zero writes on repeat. Sizing and managed replacement each passed change/repeat/restoration/repeat **1/0/1/0**. The original image and 100% size were restored, and the final import repeat made no writes. Evidence: `.local/reports/component-media-proof.json`.

Action baseline identities now canonicalize target-field order. Regression coverage migrates legacy ordered identities, preserves remote edits, and rejects conflicting historical baselines. Managed page keys resolve completed standalone page creation and duplication as well as composition, rejecting incomplete or ambiguous mappings across interfaces.

## Native custom styles

Actual MCP custom-style creation passed **1/0 writes**. Custom typography, imported-font selection and native text-style application then passed change/repeat/restoration/repeat **3/0/3/0**, after the initial typography change had already been independently verified. All original typography, font and text styling were restored. Stable style keys resolved inside the executor. Evidence: `.local/reports/style-create-proof.json` and `style-edit-proof.json`.

Cargo reset nonzero letter spacing to zero on font selection. The initial preservation guard correctly stopped. Calibration restored the exact original font/typography before explicitly acknowledging that local failure. The production operation now repairs only the observed zero reset with fresh preconditions and independent verification. Uncertain post-click verification and other drift remain latched; fault-injection tests cover lost readback and interrupted repair.

Native style duplication submitted once and captured its new selector. Its first clone comparison stopped on Cargo's changed `--text-style` display-name metadata. Independent inspection confirmed identical typography, link and hover rules. Clone comparison now excludes only that metadata and validates the new native display name; unrelated stylesheet comparison is unchanged. Re-verification and repeat made **0/0 writes**, without a second copy. Evidence: `.local/reports/style-duplicate-initial-check.json`, `style-duplicate-proof.json` and `.local/ui-audit/style-duplicate-normalization.json`. These documented calibration acknowledgments are distinct from automatic runtime recovery.

A standalone temporary package containing these component/style changes passed **125 unit tests and 58 Chromium tests** without the surrounding site repository or native calibration profile. Its package inventory contained 113 files and excluded `.local`, local configuration, credentials and dependencies. This is a recorded verification checkpoint; later capabilities have their own acceptance evidence.

## Page hierarchy acceptance

An actual MCP plan resolved a standalone page creation request through `pageKey` and read the page with zero writes. Same-parent native page reorder then passed change/repeat/restoration/repeat **1/0/1/0**, preserving unrelated tree rows and returning the page to its original position. Evidence: `.local/reports/hierarchy-acceptance.json`.

Stacked-Set desktop-homepage assignment made one write. The initial verification missed Cargo's Set indicator, which lives inside `.page-role-buttons` rather than directly under the tree row. Read-only inspection confirmed the saved desktop assignment and unchanged mobile homepage. The corrected reader recovered that pending operation with **zero writes**, then repeated with zero writes. Restoring the original combined homepage passed **1/0**, and original Set stacking was restored and verified. A final read confirmed both original homepage identities. Separate Chromium regressions cover nested Set indicators, unrelated child indicators and preservation of the other viewport.

## Native MP4 acceptance

The generic file/action workflow uploaded the original package-local synthetic MP4, inserted its native player by managed `fileKey`, and applied autoplay/mute/loop in three writes. A new durable job running the same manifests made zero writes. Playback restoration made one write, its repeat zero, and explicit video readback zero. Independent editor reload verified the native player source identity and all three playback flags, with neighboring saved source unchanged. An earlier upload whose identity was not captured remained blocked on retry with zero writes.

This proves the observed small MP4 path, not arbitrary codecs, large-file transcoding, hosted embeds, Default Controls or Poster settings. See [native video](NATIVE-VIDEO.md) for exact contracts and recovery boundaries.

## Standalone package acceptance — 2026-10-16

The final executable source and all shipped workflow examples passed **127 unit tests and 64 Chromium tests** in a separate temporary installation, with no surrounding site repository, native calibration profile or project assets. The package inventory contained 122 files (960,857 bytes at that checkpoint), excluding `.local`, local configuration and dependencies. Workflow preflight includes the native video example. Tests also verify that durable workers can execute all five snapshotted stages after the original external input workspace is deleted.

This checkpoint covers package independence, deterministic execution and the documented native authoring surface. It does not claim universal Cargo compatibility or automatic conversion of arbitrary websites. Live scope remains recorded per action in the catalog.


## Remote readiness and durable retry — 2026-10-16

The revised unit suite passed **142 tests**. New cases cover local waiting/backoff,
deferred resume with original snapshots, cancellation between attempts, creation
job preflight, preparation-only retry for sites/pages/Sets/composition/files/media,
and zero duplicate submissions after an unknown outcome. Captured site reuse also
waits for its known identity to hydrate. Legacy uncertainty and preservation guards
remain intact.

Chromium fixtures exercise incomplete dashboard cards, duplicate identity rejection,
account-menu dismissal when Escape is ignored, and submission journaling before a
native creation click followed by delayed result hydration. The complete browser
suite passed **68 tests** at this checkpoint.

A read-only actual MCP `cargo_actions_plan` probe against the existing private
calibration site returned `ok`, one status read and **zero browser writes**. Evidence
is retained locally in `.local/reports/async-readiness-probe.json`. This verifies
live dashboard/account/editor access; it does not claim live fault injection or
new native creation/upload acceptance for the retry changes. Delayed and uncertain
outcomes were injected in local unit and Chromium fixtures.

See [remote operations](REMOTE-OPERATIONS.md) for exact retry budgets, states and
identity recovery rules. Native action-family acceptance counts are unchanged.


## Expanded-Set sibling movement

A larger private hierarchy exposed that a native below-header drop on an expanded
Set inserts into it. Independent reload correctly rejected the wrong parent.
The generic drag preparation now collapses unrelated subtrees while preserving
source/destination ancestor visibility. A Chromium fixture exercises the production
move path, preserves the sibling Set's child and repeats without another write.
Unit coverage rejects ambiguous append-after-ancestor requests before submission.

Live correction used two explicit native moves: outside the previous ancestor,
then after the now-collapsed sibling Set. Both passed independent parent/order and
neighbor/descendant verification, one write each. The known failed outcome was
reviewed and acknowledged locally before correction; the runtime never silently
clears uncertain action journals.


## Font naming normalization

A real WOFF import exposed Cargo display-name normalization. The uploaded native
source was present, but the old metadata-name comparison refused to capture it.
Registration now identifies the unique exact uploaded filename in custom-font
source CSS, waits for stable hydration and retains Cargo's own label. Unit and
Chromium regressions cover normalized naming, delayed inventory, duplicate source
rejection and non-Cargo URL refusal. Source bytes remain verified independently.

The existing uploaded identity was reviewed against its exact source bytes and
unchanged staging typography, without resubmission. Resuming the original two-font
job verified both with zero writes. This is native recovery evidence; the new
submission branch's normalization and hydration faults are fixture-tested.

The combined tree/font refinement passed the complete **144 unit / 70 Chromium** regression suite. The MCP remains independent of any site repository; deployment-specific manifests and review artifacts are excluded from the package and commit.


## Native page-source attribute ordering

Cargo saved a native heading with alphabetized attributes while preserving every
value and all text. The original exact-string comparison rejected that save.
The source contract now accepts only reordered unique attributes and separator
whitespace; actual source remains in reports/baselines. The same original manifest
recovered the saved outcome through actual MCP with **zero writes**, then native
Page/Set destination inventory succeeded. No pending journal was manually cleared
for this recovery.

Unit regressions cover pending recovery, no-op repeat, genuine remote-edit
preservation and conflict, plus raw text/comments/declarations/duplicate attributes.
A Chromium Code View test accepts reordered attributes and rejects modified text.

The page-source refinement passed the complete **148 unit / 71 Chromium** suite.

## Reviewed save outcomes and native marquee speed

The MCP now exposes `cargo_actions_resolve` for explicit, audited adoption of an
interrupted save. Native acceptance reviewed a complete page source whose trailing
space Cargo serialized as a non-breaking space. The tool matched the original
pending desired value and two exact remote readbacks, recorded the prior journal
and reason, and resolved it with **zero browser writes**. Ordinary source comparison
was unchanged. Tests reject stale reviews, concurrent changes, missing journals
and known preservation failures; repeated resolution is a zero-write no-op.
Local report: `cfb1c895-ab83-4cff-860d-9ec3e99b566c.actions.json` (ignored).

Native Marquee Settings and saved Code View confirmed the signed `speed` attribute
and omitted default `-10`. Durable actual-MCP jobs changed -10 → -2, repeated,
restored -10, repeated, then changed -2 and repeated again. Every repeat performed
zero writes. The typed settings codec changes only requested attributes, preserving
rich text, links, media and unowned settings; fixture tests also detect neighboring
content corruption. Existing plain-text content edits retain custom speeds.
Final live repeat job: `01d1c519bf527b9a18abc00a95ce97e826a47bdd` (ignored).

Validation: **153 unit tests and 76 Chromium tests passed**. The transport test's
expected tool inventory was updated for the new tool and its 38-test browser file
rerun successfully; the final seven component-content checks also passed. The
catalog now records 120/307 verified families: this extends an existing settings
family and adds the explicit runtime recovery family. No client assembly is included in the
package, and no publication or paid/account operation was performed.
