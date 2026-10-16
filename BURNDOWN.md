# Cargo MCP burndown

Updated 2026-10-16. **122/308 action families verified**, 13 in progress, 173 planned. These are action counts, not effort estimates.

Generated from [action-catalog.json](action-catalog.json) with `node scripts/render-burndown.mjs`. Change the catalog to update status. Read [SPEC.md](SPEC.md) for contracts, priorities and acceptance gates.

A checked item means only its stated scope is implemented and verified. Documentation or a visible menu alone does not complete an item. `[LIVE]` records native acceptance; `[TEST]` records local tests; `[UI]` means the menu/control was observed; `[DOC]` means documentation evidence; `[INVESTIGATE]` means a required action or inferred contract still needs direct confirmation.

## Coverage and implementation follow-ups

- [x] Crawl linked Cargo 3 documentation; record hashes and extraction gaps in [docs/SOURCES.json](docs/SOURCES.json).
- [x] Survey authenticated dashboard/editor controls; retain [UI evidence](docs/UI-AUDIT.md).
- [ ] Complete conditional/selection-dependent settings enumeration, including all Backdrop parameters and inaccessible subscription/account states.
- [ ] Add complete native identity mappings for nested Sets/components and large virtualized page trees.
- [x] Add audited zero-write interrupted-save resolution with exact reviewed values, fresh readback and preservation-failure refusal (native MCP and regression validated).
- [x] Add durable background jobs with bounded progress, cancellation and checkpointed resume (fixture/MCP validated).
- [ ] Exercise native media upload interruption and replacement identity before advertising media round trips.

## M0 — Inventory, runtime and capability discovery

11/11 verified.

- [x] `sync.plan` — Plan a three-way manifest reconciliation. [LIVE] Scope: Native two-column text adapter or broader fixture schema; unsupported native types are rejected.
- [x] `sync.pull` — Export remote-only changes into a local manifest. [LIVE] Scope: Native plain text; broader column/media pull is fixture-only.
- [x] `sync.resume` — Recover an interrupted verified operation. [LIVE] Scope: Verified field-write journal and captured site identity; uncaptured site creation blocks.
- [x] `sync.resolve` — Adopt an explicitly reviewed interrupted action outcome. [LIVE] Scope: Zero-browser-write local baseline resolution: exact pending desired value, two exact reviewed native readbacks, required reason and audit receipt. Native normalized-save adoption passed; regression tests reject stale reviews, races, missing journals and preservation-failure latches, and verify idempotent repeats.
- [x] `sync.status` — Read configured adapter capabilities. [TEST] Scope: Configuration readiness only; does not assert current authentication.
- [x] `sync.inspect` — Save bounded local UI inspection artifacts. [TEST] Scope: Bounded read-only artifact capture; local files, no cookies or input values.
- [x] `sync.capabilities` — Query filtered action support and constraints. [TEST] Scope: Compact index and bounded filtered catalog pages; support scopes and evidence are separate from availability of a Cargo control.
- [x] `sync.job_start` — Start a durable background batch. [TEST] Scope: Immutable batch/workflow snapshots and native site/page/Set creation jobs. Recognized remote readiness retries locally with bounded backoff; unknown submissions never repeat. Preflight, cancellation, deferred resume and snapshot recovery tested locally. Live private page creation recovered a pre-submit readiness stall on the next attempt and captured exactly one new page.
- [x] `sync.job_status` — Read durable background job progress. [TEST] Scope: Bounded progress/result across MCP restarts, including waiting/deferred states, attempts and nextAttemptAt.
- [x] `sync.job_cancel` — Cancel a batch at its next safe checkpoint. [TEST] Scope: Current save/setup completes before cancellation; journals and locks remain intact. Regression tested.
- [x] `sync.job_resume` — Resume a deferred, interrupted or cancelled job. [TEST] Scope: Deferred, interrupted, cancelled or failed jobs resume original snapshots and journals with a bounded retry budget. Live owners or stale browser locks block unsafe resume.

## M1 — Sites, pages, Columns and text

33/48 verified.

- [x] `sites.list` — List account sites and native identities. [LIVE] Scope: Authenticated Cargo-generated-subdomain dashboard inventory with native IDs; live read-only MCP proof.
- [x] `sites.create` — Create a private site from a template. [LIVE] Scope: Blank template only; private site. Stable request key, account check, captured ID, reload and reuse proof.
- [x] `sites.open` — Open a site's editor or preview. [LIVE] Scope: Open and verify the configured private editor origin and native home page; live read-only proof.
- [ ] `sites.duplicate` — Duplicate an existing site. **IN PROGRESS** [UI] Scope: Stable-key private-source site duplication via observed dashboard menu; captured identity and interruption/reuse tests implemented, native acceptance pending.
- [x] `sites.rename` — Change site name. [LIVE] Scope: Native site title in Publish Settings; private draft write/repeat/restore verified. Exact title whitespace is retained in preconditions and client-change comparisons, including Cargo template titles with trailing spaces.
- [ ] `sites.slug` — Change Cargo subdomain. [UI] · account
- [x] `sites.copy_link` — Copy site URL. [LIVE] Scope: Return canonical Cargo subdomain URL for the verified native site; no publishing.
- [ ] `sites.trash` — Move site to Trash. [UI] · delete
- [ ] `sites.restore` — Restore a trashed Cargo 3 site. [DOC]
- [x] `pages.list` — Read page and Set hierarchy. [LIVE] Scope: Expand nested Sets and traverse virtualized rows twice; validate unique IDs, parent links and cycles. Native small-tree proof and simulated large-tree regression.
- [x] `pages.create` — Create a native page. [LIVE] Scope: Standalone blank pages via cargo_create_page (create/name then zero-write reuse), with no imposed Columns. Captured IDs, title recovery and later editor changes preserved. cargo_compose separately creates its documented two-column layout.
- [x] `pages.rename` — Rename a page. [LIVE] Scope: Existing page title; select the page, then double-click its title. Native write/repeat/restore verified.
- [x] `pages.open` — Select an existing page. [LIVE] Scope: Open a known native page and return selected title/editor URL.
- [x] `pages.reorder` — Reorder pages or Sets. [LIVE] Scope: Same-parent native pointer reorder between simultaneously visible endpoints; independent tree/neighbor verification and change/repeat/restoration/repeat1/0/1/0. Parent changes require pages.move. Unrelated Sets collapse before drag so a sibling drop cannot become a child drop. Appending after an ancestor Set requires an explicit move out first.
- [x] `pages.move` — Move a page into or between Sets. [LIVE] Scope: Native pointer drag; parent and before-sibling anchors, independent reload and unaffected-neighbor check. Endpoints must be simultaneously visible. Unrelated Sets collapse before drag so a sibling drop cannot become a child drop. Appending after an ancestor Set requires an explicit move out first.
- [x] `pages.duplicate` — Duplicate page content and settings. [LIVE] Scope: Duplicate an observed native page under a stable request key; capture new ID and reuse without another copy.
- [ ] `pages.copy` — Copy a published page for another site. [UI]
- [ ] `pages.paste` — Paste a copied native page into a site. [DOC]
- [ ] `pages.delete` — Delete a page. [UI] · delete
- [ ] `pages.delete_all` — Delete every page in a site. [UI] · delete
- [x] `pages.homepage` — Assign desktop and mobile home pages. [LIVE] Scope: Global ownership per desktop/mobile viewport with shared page/Set aliases. Native desktop assignment, zero-write recovery/repeat, original combined-home restoration and zero-write acknowledgment/repeat verified.
- [ ] `pages.stack_site` — Stack the site's pages. **IN PROGRESS** [UI] Scope: Native reader implemented; mutation deliberately disabled because observed toggle did not survive independent reload. Requires further calibration.
- [x] `pages.tags` — Set page tags. [LIVE] Scope: Native comma-separated tags, exact list reconciliation; write/repeat/restore verified.
- [ ] `pages.thumbnail` — Set image or video page thumbnail. [DOC]
- [x] `pages.index_visibility` — Include or exclude page from thumbnail indexes. [LIVE] Scope: Native thumbnail-index exclusion toggle.
- [ ] `pages.password` — Set or remove page password. [DOC] · account
- [x] `pages.direct_link` — Read a page's direct URL. [LIVE] Scope: Read the native client iframe page URL; private draft access is not a public deployment.
- [x] `pages.settings` — Read page settings and local overrides. [LIVE] Scope: Read Hide Page, tags and index visibility for a known native page.
- [x] `text.reconcile` — Edit plain text with conflict-aware reconciliation. [LIVE] Scope: Existing page with one two-column component; left/right plain text only. Rich targets rejected.
- [x] `text.rich_edit` — Edit rich text while preserving inline structure. [LIVE] Scope: Typed paragraphs/runs in a native Column, bold/italic/underline and safe links. Optional componentId selects among direct components with 1–12 slots; explicit third-slot write/repeat and neighboring-component preservation passed. Legacy write/no-op, client-preserve/conflict/pull/adoption passed.
- [x] `text.style_apply` — Apply a named text style. [LIVE] Scope: Whole supported native Column content; observed built-in/custom styles, including managed styleKey. Native custom-style application/restoration passed on an identified multi-component page, with zero-write repeats.
- [x] `text.format` — Set local text formatting. [LIVE] Scope: Whole-column uniform bold/italic/underline; native write/no-op/restore verified. Mixed requested marks are rejected.
- [ ] `text.appearance` — Set local text appearance. [DOC]
- [ ] `text.fit_width` — Scale selected text to its container. [DOC]
- [x] `text.list` — Create or change a formatted list. [LIVE] Scope: Native whole-column bullet list change/repeat/restore/repeat passed, retaining rich marks and paragraph content. Typed numbered/lineated variants have local coverage.
- [x] `text.align` — Align selected text or media. [LIVE] Scope: Native whole-column center alignment, restoration and zero-write repeats passed; unsupported inline CSS or mixed structure is rejected.
- [ ] `text.button` — Insert a button using a text-style preset. [DOC]
- [x] `columns.create` — Insert a native Columns component. [LIVE] Scope: Standalone append of an identified native Columns component through supported Code View; typed 1–12 columns and gutter, preserving existing content. Actual MCP three-column creation/repeat 1/0, native editor controls and independent reload verified. Existing components are never replaced; the legacy composer remains separate.
- [x] `columns.list` — Inventory native Columns components. [LIVE] Scope: Read bounded saved-source inventory with standard HTML component IDs, direct/nested status, counts, slots and addressability. Actual MCP inventory of multiple components verified; no DOM or layout mutation.
- [ ] `columns.wrap` — Wrap selected content in Columns. [DOC]
- [x] `columns.count` — Add or remove columns. [LIVE] Scope: One direct native Columns component selected by optional standard HTML componentId; 1–12 columns, refusing removal of nonempty columns. Native explicit 3→4→3 and legacy 2→3→2, independent reload, preserved neighbors and zero-write repeats verified.
- [x] `columns.widths` — Set column widths on the twelve-unit grid. [LIVE] Scope: Explicit twelve-unit widths on a direct native Columns component; optional componentId targets multi-component pages. Native [3,4,5] on three columns and legacy [4,8], independent reload, retained source and zero-write repeats verified.
- [x] `columns.gutter` — Set column gutter. [LIVE] Scope: Numeric gutter on a direct native Columns component, with optional explicit componentId on multi-component pages. Native explicit 2→3→2 and legacy 1→2→1, reload/preservation and zero-write repeats verified.
- [x] `columns.reset_widths` — Restore equal column widths. [LIVE] Scope: Restore automatic equal widths using shared columns.widths ownership. Native explicit three-column and legacy two-column restoration/repeat verified.
- [x] `columns.mobile_stack` — Toggle vertical stacking on mobile. [LIVE] Scope: Native mobile-stack and mobile-hide-empty attributes; write/repeat/restore/repeat passed without altering content or other attributes.
- [x] `sync.compose` — Compose managed native pages and text. [LIVE] Scope: One native two-column layout per managed page, initial naming only; repeat/client-edit/conflict behavior live verified.
- [x] `sync.compose_pull` — Export client-only composition edits. [LIVE] Scope: Managed native two-column plain-text pages; remote-only export, unchanged source, zero-write adoption and no-op repeat verified through MCP.
- [x] `text.rich_read` — Read structured rich text from a native Column. [LIVE] Scope: Read typed paragraphs/runs from a native Column. Explicit componentId supports direct components with 1–12 slots on multi-component pages; legacy targets require one direct two-column layout. Unsupported rich structure/attributes rejected.

## M2 — Sets, assets and navigation

27/38 verified.

- [x] `sets.create` — Create a Set. [LIVE] Scope: Private root Set creation with captured native ID, stable request key, independent reload and no-op retry.
- [x] `sets.rename` — Rename a Set. [LIVE] Scope: Existing Set title through selected native row; reload and restoration verified.
- [x] `sets.nest` — Nest or unnest Sets. [LIVE] Scope: Native Set drag into/out of another Set, descendants retained; cycle rejection and reload verified. Visible endpoints only. Unrelated Sets collapse before drag so a sibling drop cannot become a child drop. Appending after an ancestor Set requires an explicit move out first.
- [x] `sets.stack` — Stack pages within a Set. [LIVE] Scope: Observed native Set checkbox; write/repeat/restore/repeat passed with 1/0/1/0 browser writes. Bounded hovered-menu dwell avoids ignored early clicks. Whole-site stacking remains gated.
- [x] `sets.homepage` — Assign a Set as homepage. [LIVE] Scope: Desktop homepage assignment to an already-stacked native Set, with shared page/Set viewport ownership. One saved write recovered without another mutation; repeat0, original homepage restoration1/0. Other viewport and original stacking state verified. Native Set role indicators are read separately from page indicators.
- [x] `pinning.set` — Pin or unpin a page. [LIVE] Scope: Native enable/repeat/disable verified; reads inspect row icons without activating inactive modes. Refuses implicit replacement of Overlay.
- [x] `pinning.layout` — Configure pinned-page behavior. [LIVE] Scope: Native adjustContents/fixed/overlayContents partial properties verified write/repeat/restore/repeat. Top/bottom placement is independently owned by pinning.position. Required adjustment is read as enabled; enable-before-disable ordering and nonempty behavior validation preserve conditional controls. Unowned behaviors are independently checked.
- [x] `pinning.position` — Set pinned page position. [LIVE] Scope: Native top/bottom pin placement via observed pin indicator; write/repeat/restore/repeat1/0/1/0. Requires an already pinned page; does not change pin mode.
- [x] `pinning.breakpoints` — Choose pinned-page visibility. [LIVE] Scope: Native desktop/mobile visibility verified write/repeat/restore/repeat; disabling both requires explicit unpin.
- [ ] `pinning.scope` — Scope a pinned page through Set membership. [DOC]
- [x] `assets.list` — List page assets or site library. [LIVE] Scope: Page-local uploaded image inventory with captured native hash and freight URLs. Site-wide Library/Files not included.
- [x] `assets.upload_image` — Upload image assets. [LIVE] Scope: Local PNG/JPEG/WebP/GIF/SVG up to20MB; captured native hash before insertion. Legacy and explicit component-targeted native insertion, upload-only libraries, zero-write repeats and captured-identity recovery verified. Multi-component upload+insertion3/repeat0.
- [x] `assets.upload_file` — Upload general files. [LIVE] Scope: TXT and original synthetic TTF file-library uploads, plus a small original MP4 through the page Images library, verified with captured URLs, independent reload and zero-upload repeats. MP4 identity is distinct from its generated thumbnail. Uncaptured MP4 retry blocked with zero writes. Stable keys, immutable bytes and captured/unknown-outcome recovery tested locally; other accepted extensions await native proof.
- [x] `assets.original` — Open or download original media. [LIVE] Scope: Read original image URL from the observed native page gallery; known asset ID required.
- [x] `assets.copy_url` — Read a file's URL. [LIVE] Scope: Return original freight image URL for a known native hash; no OS clipboard dependency.
- [ ] `assets.remove` — Remove an asset from its owning page. [DOC] · delete
- [x] `images.insert` — Insert a native image. [LIVE] Scope: Native image drag into explicitly empty single two-column slot; neighbor preservation, independent reload and no-op repeat verified. Client replacement is preserved.
- [x] `images.replace` — Replace image while retaining local settings. [LIVE] Scope: Replace the native media hash in one explicit Column while preserving attributes, caption and neighbors. Legacy and componentId targets verified change/repeat/restore/repeat1/0/1/0; uploaded assetKey resolves without agent mapping.
- [x] `images.size` — Set image sizing behavior. [LIVE] Scope: Typed native width/height/fit sizing via supported Code View. Legacy and explicit componentId targets verified change/repeat/restore/repeat1/0/1/0; caption/ALT/neighbors preserved. Safe unique asset-hash aliases retain shared ownership.
- [x] `images.caption` — Add or edit a media caption. [LIVE] Scope: Plain native figcaption for a unique image hash; native write/no-op/restore verified. Rich captions rejected.
- [x] `images.zoom` — Enable global image zoom or local opt-out. [LIVE] Scope: Global image zoom checkbox; write/repeat/restore verified. Local opt-out remains unsupported.
- [ ] `images.scroll_animation` — Enable or disable media scroll animation. [DOC]
- [x] `images.html_class` — Set a media element class in its HTML editor. [LIVE] Scope: Custom image classes via native Code View, retaining native zoomability, captions, attributes and neighbors. Native write/repeat/restore/repeat passed1/0/1/0; arbitrary-layout targeting has Chromium fixture coverage.
- [x] `images.alt` — Set image alternative text. [LIVE] Scope: ALT textarea for a unique native image hash on a page, up to 600 characters; write/repeat/restore verified. Neighboring structure retained.
- [x] `links.page` — Link content to a native page. [LIVE] Scope: Whole-column native Page/Set links with rel=history and relative slugs validated against the current editor destination menu. Actual MCP write/repeat/remove/repeat1/0/1/0; shared link baseline and neighboring source preserved.
- [x] `links.destinations` — List native Page and Set link destinations. [LIVE] Scope: Read native Link to Page options using a nonempty selectable text Column. Returns actual destination slugs in local reports; zero browser writes.
- [ ] `links.home` — Link to the configured homepage. [DOC]
- [ ] `links.adjacent` — Link to previous next or random page. [DOC]
- [ ] `links.tags` — Link to a tagged-page collection. [DOC]
- [x] `links.external` — Link to an external URL. [LIVE] Scope: Whole-column uniform HTTP(S) link using shared rich codec; exact destination baseline, native write/no-op/removal verified.
- [x] `links.email` — Add an email link. [LIVE] Scope: Whole-column mailto link; native insertion/removal verified using a synthetic example.test address. No message sent.
- [ ] `links.contact_form` — Link to the built-in contact form. [DOC]
- [ ] `links.quick_view` — Open a URL through Quick View. [DOC]
- [ ] `links.close_overlay` — Create an overlay-close link. [DOC]
- [x] `links.remove` — Remove an existing link. [LIVE] Scope: Remove a uniform whole-column link, preserving text/marks and exact destination baseline; native removal verified.
- [ ] `navigation.menu` — Compose a native menu from page links. [DOC]
- [ ] `navigation.copy_recipe` — Paste Cargo's native menu-page recipe. [DOC]
- [x] `pages.hide` — Toggle the native Hide Page setting. [LIVE] Scope: Native Hide Page toggle; does not establish privacy/password protection.

## M3 — Design, responsive layout and interactions

36/108 verified.

- [x] `overlays.set` — Enable or disable page overlay. [LIVE] Scope: Native enable/repeat/remove verified; Remove Overlay changes mode only, never deletes page. Refuses implicit replacement of Pin.
- [x] `overlays.open_rules` — Configure overlay opening. [LIVE] Scope: onLoad/closeOthers native controls verified write/repeat/restore/repeat.
- [x] `overlays.close_rules` — Configure overlay closing. [LIVE] Scope: clickout/navigation/selfClose native controls verified write/repeat/restore/repeat. Conditional delay has local coverage, no live acceptance yet.
- [x] `overlays.transition` — Choose overlay transition preset. [LIVE] Scope: Native preset enum observed and Fade write/repeat/restore/repeat verified. Variations/custom settings not exposed.
- [ ] `overlays.custom_transition` — Customize opening and closing transitions. [DOC]
- [ ] `overlays.preview` — Preview overlay transition. [DOC]
- [ ] `overlays.reset` — Reset custom transition to preset. [DOC]
- [x] `styles.list` — Read available text styles. [LIVE] Scope: Observed native text-style IDs/names from the built-in selector; live read-only MCP proof.
- [x] `styles.create` — Create a text style. [LIVE] Scope: Stable-key native custom text style creation; captured selector, independent inventory/CSS preservation, write/repeat 1/0. Unknown submission without a captured identity blocks retries.
- [x] `styles.edit` — Edit text-style typography. [LIVE] Scope: Native Bodycopy font size and custom-style font size, line height and letter spacing; managed style keys and validated selectors. Custom change/repeat/restoration/repeat passed with independent reload.
- [ ] `styles.rename` — Rename a text style. [INVESTIGATE] Scope: Related capability is documented; exact editor control and operation contract still require UI confirmation.
- [x] `styles.duplicate` — Duplicate a text style. [LIVE] Scope: Observed native Duplicate flow; one captured copy, independently verified source style rules and unrelated CSS, then captured-copy recovery/repeat with0/0 writes. Only native display-name metadata is excluded from clone comparison; original style retained.
- [ ] `styles.delete` — Delete a text style. [DOC] · delete
- [ ] `styles.mobile` — Set mobile text-style overrides. [DOC]
- [ ] `styles.link_color` — Set or reset link color. [DOC]
- [ ] `styles.link_underline` — Set link underline and color. **IN PROGRESS** [DOC] Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified.
- [ ] `styles.features` — Configure OpenType features and alternates. [DOC]
- [ ] `styles.glyphs` — Browse and copy font glyphs. [DOC]
- [ ] `styles.css` — Edit additional text-style CSS. [DOC]
- [x] `fonts.upload` — Upload custom webfonts. [LIVE] Scope: WOFF1 native Add Fonts registration with captured rendered font-face/source URL, exact uploaded-byte verification, immutable snapshots and no duplicate repeat. Actual MCP registration/repeat1/0 and fontKey selection/restoration verified. WOFF2/TTF/OTF and external embeds are outside this importer scope.
- [ ] `fonts.embed` — Add a font-service embed. [DOC]
- [x] `fonts.list` — List available native font presets. [LIVE] Scope: Native font-picker inventory with category deduplication, stable definition IDs and bounded active-state readiness. Full inventory remains in local report; actual MCP read verified with zero writes.
- [x] `fonts.select` — Assign a font to a text style. [LIVE] Scope: Observed native font presets for built-in and custom text styles, using fontId/fontKey and styleId/styleKey. Preserves size, line height and tracking; only the observed tracking-to-zero side effect is repaired locally. Other drift or uncertain post-click verification latches; repeats make no writes.
- [x] `layout.read` — Read default and local page layout. [LIVE] Scope: Observed local/default native layout control values; live local-scope read proof.
- [x] `layout.width` — Set page width and horizontal position. [LIVE] Scope: Local numeric width only live verified; position/default-scope contracts still need independent acceptance.
- [x] `layout.padding` — Set unified or per-side content padding. [LIVE] Scope: Unified local padding; per-side controls remain unsupported.
- [x] `layout.inset` — Set unified or per-side outer inset. [LIVE] Scope: Unified local inset; per-side controls remain unsupported.
- [x] `layout.alignment` — Set page content alignment. [LIVE] Scope: Local horizontal text alignment.
- [x] `layout.height` — Set minimum viewport height and vertical alignment. [LIVE] Scope: Local full-height toggle; vertical alignment contract still needs independent acceptance.
- [ ] `layout.background` — Set page or content background. [DOC]
- [x] `layout.border` — Set page border. [LIVE] Scope: Local page border width; native change, zero-write repeat and restoration verified. Other exposed border fields still need individual acceptance.
- [x] `layout.shadow` — Set page shadow. [LIVE] Scope: Local page shadow offset; native change, zero-write repeat and restoration verified. Other exposed shadow fields still need individual acceptance.
- [ ] `layout.content_background_height` — Limit content background to content height. [DOC]
- [ ] `layout.reset_override` — Restore a local value to its default. [DOC]
- [ ] `site_style.background` — Set site background. [DOC]
- [x] `site_style.border` — Set overall site border. [LIVE] Scope: Global site border width; write/repeat/restore verified. Radius/margin typed but not separately live-validated.
- [ ] `site_style.color_filter` — Apply global color filter. [DOC]
- [ ] `site_style.active_link` — Style active navigation links. [DOC]
- [x] `site_style.rule_style` — Style horizontal rules. [LIVE] Scope: Native horizontal-rule height as CSS dimension; write/repeat/restore verified. Margin awaits separate validation.
- [x] `site_style.spelling` — Toggle browser spelling and grammar checks. [LIVE] Scope: Native editor spelling checkbox; reads never toggle it. Write/repeat/restore and Chromium no-read-mutation regression verified.
- [ ] `insert.horizontal_rule` — Insert a horizontal rule. [DOC]
- [ ] `insert.icon` — Insert an icon. [DOC]
- [x] `galleries.create` — Create a gallery from selection or placeholders. [LIVE] Scope: Native grid and slideshow creation from uploaded page-local image identities, including explicit componentId on multi-component pages. Actual background workflow creation/repeat passed; generated layout slots normalized and all neighboring native components preserved. Freeform creation remains unsupported without geometry.
- [x] `galleries.mode` — Change gallery layout. [LIVE] Scope: Native grid↔columnized and grid↔slideshow type changes, restoration and no-op repeats verified. galleries.mode and galleries.type share ownership. Generated slots and observed neutral slideshow image defaults normalize; nondefault attributes, captions and neighboring source remain protected. Freeform creation remains gated.
- [ ] `galleries.add` — Add items to a gallery. [DOC]
- [ ] `galleries.replace` — Replace an item or placeholder. [DOC]
- [x] `galleries.reorder` — Reorder gallery items. [LIVE] Scope: Exact permutation of unique native image hashes; native reverse/repeat/restore/repeat passed with caption/item preservation and stable assetKey references.
- [ ] `galleries.remove_item` — Remove a gallery item. [DOC] · delete
- [ ] `galleries.remove` — Remove a gallery container. [DOC] · delete
- [ ] `galleries.grid` — Configure grid or columnized layout. [DOC]
- [ ] `galleries.justify` — Configure justified gallery rows. [DOC]
- [ ] `galleries.row_end` — Designate an image as row end. [DOC]
- [ ] `galleries.clear_rows` — Clear all designated row breaks. [DOC]
- [ ] `galleries.freeform_position` — Position or resize freeform items. [DOC]
- [ ] `galleries.freeform_duplicate` — Duplicate a freeform item. [DOC]
- [ ] `galleries.freeform_transform` — Shift fit or zoom all freeform items. [DOC]
- [ ] `galleries.freeform_snap` — Configure magnetic snapping. [DOC]
- [x] `galleries.slideshow` — Configure slideshow playback and navigation. [LIVE] Scope: Native partial transition, speed, navigation, captions, autoplay, delay and hover-pause settings. Legacy full-setting change/repeat/restore/repeat passed; explicit component targeting on a multi-component page passed delay/autoplay change and restoration with zero-write repeats. Images, unowned settings and neighboring source preserved.
- [ ] `galleries.mobile` — Configure gallery mobile layout. [DOC]
- [ ] `indexes.create` — Insert a Thumbnail Index. [DOC]
- [ ] `indexes.filter` — Filter indexed pages. [DOC]
- [ ] `indexes.layout` — Configure index gallery layout. [DOC]
- [ ] `indexes.captions` — Show page titles and tags. [DOC]
- [ ] `indexes.mobile` — Configure mobile index layout. [DOC]
- [x] `marquee.create` — Wrap text or media in a marquee. [LIVE] Scope: Native plain-text marquee creation in an empty Column; legacy and explicit component-targeted multi-component background workflows passed creation and zero-write repeat. Runtime clones are excluded from saved-source ownership.
- [x] `marquee.content` — Edit marquee content and links. [LIVE] Scope: Plain-text native marquee content update, preserving settings and neighbors; write/repeat/restore/repeat verified.
- [x] `marquee.settings` — Configure marquee movement. [LIVE] Scope: Native horizontal marquee height, pointer interaction and signed speed in stable property subsets. Speed write/repeat/restore/repeat passed through durable MCP jobs; rich content, links, media, unowned attributes and neighboring Columns are preserved by the settings codec. Speed is bounded to -100…100 by the executor; rich-content authoring remains separate.
- [ ] `marquee.preview` — Preview a marquee outside edit selection. [DOC]
- [ ] `effects.rotation` — Set rotation and optional spinning. [DOC]
- [ ] `effects.border` — Apply local border effect. [DOC]
- [ ] `effects.shadow` — Apply local shadow effect. [DOC]
- [ ] `effects.blink` — Configure blinking. [DOC]
- [ ] `effects.eyeroll` — Rotate selected elements toward the pointer. [DOC]
- [ ] `effects.draggable` — Allow visitor-only dragging. [DOC]
- [ ] `backdrops.set` — Assign or change a page Backdrop. [UI]
- [ ] `backdrops.settings` — Configure type-specific backdrop properties. [DOC] Scope: Enumerate settings per Backdrop type; the public article does not enumerate every parameter.
- [ ] `backdrops.split` — Split backdrop and page content. [DOC]
- [ ] `backdrops.clip` — Clip backdrop during page scrolling. [DOC]
- [ ] `backdrops.randomize` — Randomize backdrop parameters. [DOC]
- [ ] `backdrops.media` — Select included backdrop media. [DOC]
- [ ] `backdrops.focal_point` — Set wallpaper focal point. [DOC]
- [ ] `backdrops.fit` — Choose fill-window or fit-window mode. [DOC]
- [ ] `backdrops.cycle` — Enable wallpaper slideshow or Morph cycling. [DOC]
- [ ] `backdrops.video` — Set video backdrop source. [DOC]
- [ ] `layering.page_blend` — Set page blend mode. [DOC]
- [ ] `layering.content_blend` — Set content blend mode. [DOC]
- [ ] `layering.content_blur` — Blur behind page content. [DOC]
- [ ] `layering.page_blur` — Blur behind a pinned or overlay page. [DOC]
- [x] `scroll.preset` — Choose media scroll animation or transition. [LIVE] Scope: Native preset dropdown; Fade In selection, no-op repeat and restoration verified. Individual presets share the observed dropdown but are not visually validated.
- [ ] `scroll.preview` — Preview scroll effect in demo window. [DOC]
- [ ] `scroll.css` — Customize animation keyframes and timing. [DOC]
- [ ] `scroll.item_opt_out` — Disable scroll effects on selected media. [DOC]
- [x] `quick_view.settings` — Configure Quick View appearance. [LIVE] Scope: Quick View width; write/repeat/restore verified. Other typed controls await separate acceptance.
- [ ] `quick_view.preview` — Exercise a Quick View link in preview. [DOC]
- [x] `video.insert` — Insert a native video. [LIVE] Scope: Native MP4 insertion into an empty Column, including explicit component targets and managed fileKey resolution. Actual MCP upload/insert/playback workflow: 3 writes, repeat 0. Original video identity and neighboring saved source independently verified; no replacement or hosted embeds.
- [x] `video.settings` — Set video playback behavior. [LIVE] Scope: Native autoplay, muted and loop settings with independent rendered-player verification; restoration 1 write, repeat 0. Autoplay requires mute. Default Controls and Poster remain unimplemented; their persisted semantics were not established.
- [ ] `video.poster` — Set video poster image. [DOC]
- [ ] `video.embed` — Embed a supported hosted-video URL. [DOC]
- [x] `mobile.preview` — Toggle desktop or mobile preview. [LIVE] Scope: Switch native viewport radio to mobile and verify selected state; no document write.
- [ ] `mobile.scale` — Set proportional mobile scale. [DOC]
- [ ] `mobile.padding` — Set mobile padding offset. [DOC]
- [ ] `mobile.borders` — Disable borders on mobile. [DOC]
- [ ] `mobile.page_width` — Maximize mobile page widths. [DOC]
- [ ] `mobile.image_width` — Maximize mobile image widths. [DOC]
- [x] `styles.variable_axes` — Adjust variable-font axes. [LIVE] Scope: Bodycopy Diatype weight axis live verified; other axes/fonts are conditional and unverified.
- [ ] `contact.appearance` — Set native contact-form appearance. **IN PROGRESS** [UI] Scope: Typed observed native controls; acceptance pending.
- [ ] `styles.appearance` — Set native text-style box appearance. **IN PROGRESS** [UI] Scope: Typed observed native controls; acceptance pending.
- [x] `galleries.read` — Read native gallery type and ordered image identities. [LIVE] Scope: Shared saved-source reader verified by native gallery create/type/order proof; returns gallery type and ordered image identities for one reserved Column.

## M4 — Code, embeds, special widgets and metadata

10/28 verified.

- [x] `clock.create` — Insert a live clock. [LIVE] Scope: Native digital-clock creation with typed timezone/format in an empty Column; legacy and explicit component-targeted three-column background workflows passed creation and zero-write repeat, retaining neighboring content.
- [x] `clock.zone` — Select local time or an explicit timezone. [LIVE] Scope: Native clock timezone update (Toronto↔UTC), source/neighbor preservation and zero-write repeats verified.
- [x] `clock.format` — Configure clock display and template. [LIVE] Scope: Native clock format, 24-hour mode and hour padding; change/repeat/restore/repeat verified.
- [ ] `clock.style` — Style clock parts through CSS. [DOC]
- [ ] `flying_object.create` — Add a flying-image effect. [DOC]
- [ ] `flying_object.settings` — Configure flying-object motion. [DOC]
- [ ] `audio.insert` — Insert a native audio player. [DOC]
- [ ] `audio.settings` — Configure audio-player options. [INVESTIGATE] Scope: Related capability is documented; exact editor control and operation contract still require UI confirmation.
- [ ] `audio.style` — Style native player controls through CSS. [DOC]
- [ ] `embeds.insert` — Insert a third-party embed through content or Code View. [DOC]
- [x] `code.read` — Read site or page code. [LIVE] Scope: Native CodeMirror readback for page HTML/CSS and site HTML/CSS; all four live read-only MCP cases passed.
- [x] `code.site_css` — Patch site-wide CSS. [LIVE] Scope: Exact native source write/repeat/restore/repeat verified. CSS autosaves; HTML requires Update. Full source remains local; unexpected normalization blocks.
- [x] `code.site_html` — Patch site-wide custom HTML or scripts. [LIVE] Scope: Exact native source write/repeat/restore/repeat verified. CSS autosaves; HTML requires Update. Full source remains local; unexpected normalization blocks.
- [x] `code.page_html` — Patch a page's native content code. [LIVE] Scope: Explicit native page HTML replacement with expected-source checks, Update, independent reload and no-op recovery. Attribute order/spacing between unique attributes may normalize; text, values, comments, raw-text elements and unsupported syntax remain exact. Preserve native elements for editability.
- [x] `code.page_css` — Patch page-scoped CSS. [LIVE] Scope: Exact native source write/repeat/restore/repeat verified. CSS autosaves; HTML requires Update. Full source remains local; unexpected normalization blocks.
- [ ] `code.snippet` — Edit a function-specific CSS snippet. [DOC]
- [x] `seo.title` — Set site title. [LIVE] Scope: Native site title in Publish Settings, sharing ownership with sites.rename. Actual MCP write and independent zero-write repeats verified. Exact whitespace preconditions and alias preservation/conflict regressions protect concurrent edits; no per-page SEO metadata implied.
- [ ] `seo.description` — Set site description. [UI]
- [ ] `seo.keywords` — Set optional meta keywords. [UI]
- [ ] `seo.favicon` — Upload and select favicon. [UI]
- [ ] `seo.preview_image` — Set default custom or absent sharing image. **IN PROGRESS** [UI] Scope: Typed screenshot/none modes from observed native selector; upload-image mode requires separate asset handling.
- [ ] `analytics.install` — Add analytics code to site HTML. [DOC]
- [ ] `insert.placeholder_text` — Insert Cargo placeholder text. [UI] Scope: Explicit author intent only; never used to invent missing client copy.
- [ ] `insert.placeholder_images` — Insert Cargo placeholder images. [UI]
- [ ] `assistant.open` — Open Cargo Assistant. [UI] Scope: UI entry observed; not an automation-engine dependency.
- [ ] `assistant.ask` — Submit a request to Cargo Assistant. [INVESTIGATE] · message Scope: Prompt submission not exercised; optional third-party AI interaction, excluded from deterministic batches.
- [ ] `help.open` — Open Cargo information or help. [UI]
- [x] `video.read` — Read native video identity and playback settings. [LIVE] Scope: Actual MCP zero-write read of native MP4 identity, original URL and persisted autoplay/muted/loop settings. Empty targets return null; full result stays in local report.

## M5 — Publishing, workspace/account, access and domains

5/45 verified.

- [ ] `folders.list` — List workspace folders. [DOC]
- [ ] `folders.create` — Create a folder. [DOC]
- [ ] `folders.rename` — Rename a folder. [DOC]
- [ ] `folders.reorder` — Reorder folders. [DOC]
- [ ] `folders.add_site` — Place a site in a folder. [DOC]
- [ ] `folders.remove` — Remove a folder while retaining sites. [DOC] · delete
- [ ] `folders.public` — Enable or disable public folder viewing. [DOC] · publish
- [x] `publishing.status` — Inspect draft and published state. [LIVE] Scope: Private-site indicator and editor publish-state readback only; no publication.
- [x] `publishing.preview` — Open visitor draft preview without publication. [LIVE] Scope: Enter Preview Draft for a known native page, including the observed macOS shortcut suffix, and verify that page leaves editing mode. Actual durable MCP read returned zero writes with private draft status retained. Preview uses the browser viewport; editor mobile simulation does not set that viewport. No publishing or arbitrary preview toggle contract.
- [ ] `publishing.publish` — Publish current draft changes. [UI] · publish
- [ ] `publishing.visibility` — Set public private or password-protected access. [UI] · publish
- [ ] `publishing.discard` — Discard unpublished changes. [DOC] · delete
- [ ] `publishing.save_as_site` — Save draft as a new published site. [DOC] · publish
- [ ] `publishing.undo` — Undo an action within current edit session. [DOC]
- [ ] `publishing.redo` — Redo within current edit session. [DOC]
- [ ] `contact.recipient` — Configure contact-form recipient. [UI] · account
- [ ] `contact.submit` — Submit a visitor contact form. [INVESTIGATE] · message Scope: Related capability is documented; exact editor control and operation contract still require UI confirmation.
- [x] `collaborators.list` — List site users and roles. [LIVE] Scope: Native Users-panel inventory with email/role identity and locked controls; read-only MCP proof. Pending invitations and display-name email titles covered by local browser fixtures; 200-member bound.
- [ ] `collaborators.invite` — Invite a site collaborator by email. **IN PROGRESS** [TEST] · message Scope: Explicit stable-key invitation with reviewed account, role, journal-before-submit, observation-only recovery and unrelated-member preservation. Local unit/Chromium tests; no live invitation submitted. Validation boundary: Do not send live invitations or change live roles during this implementation pass; native mutation acceptance remains pending.
- [ ] `collaborators.role` — Change collaborator permissions. **IN PROGRESS** [TEST] · account Scope: Explicit existing-member role change with reviewed account/old role, locked/self-role refusal, journal and observation-only retry. Local unit/Chromium tests; live mutation validation pending. Validation boundary: Do not send live invitations or change live roles during this implementation pass; native mutation acceptance remains pending.
- [ ] `collaborators.remove` — Remove a collaborator. [DOC] · account
- [x] `account.identity` — Read current account identity. [LIVE] Scope: Hash-only identity from the authenticated dashboard; no email/name disclosure in tool output.
- [ ] `account.username` — Change account username. [DOC] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `account.password` — Change account password. [UI] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `account.email` — Change primary or backup email. [UI] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `account.subscription` — Manage subscription plan. [UI] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `account.payment_method` — Add or remove a payment method. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `account.invoices` — Download invoices. [UI]
- [ ] `account.logout` — End dedicated browser session. [DOC] · account
- [ ] `domains.list` — List account domains and connections. [UI]
- [ ] `domains.buy` — Buy a new domain. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `domains.connect` — Connect an existing domain to a site. [UI] · publish
- [ ] `domains.subdomain` — Connect a subdomain. [DOC] · publish
- [ ] `domains.disconnect` — Remove a domain connection. [DOC] · publish
- [ ] `domains.registrar_dns` — Configure third-party registrar nameservers or CNAME. [DOC] · external Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `dns.list` — Read DNS records. [DOC]
- [ ] `dns.create` — Add a DNS record. [DOC] · account
- [ ] `dns.edit` — Edit a DNS record. [INVESTIGATE] · account Scope: Related capability is documented; exact editor control and operation contract still require UI confirmation.
- [ ] `dns.remove` — Remove a DNS record. [INVESTIGATE] · delete Scope: Related capability is documented; exact editor control and operation contract still require UI confirmation.
- [ ] `dns.mail` — Install provider-supplied email records. [DOC] · account
- [ ] `migration.subscription` — Transfer eligible Cargo 2 upgrade. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `migration.domain` — Connect an existing Cargo 2 domain to Cargo 3. [DOC] · publish
- [ ] `account.appearance` — Configure editor/workspace appearance. [UI] · account
- [ ] `domains.configuration_service` — Request Cargo domain configuration service. [DOC] · external Scope: Separate explicit request; third-party domain-host credentials may be required. Never include secrets in model output or routine sync. Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [x] `sites.handoff` — Plan an Admin-access handoff to another account. [LIVE] Scope: Read-only native account/site/member inspection and next-step plan. Explicitly distinguishes Admin access from unestablished primary-ownership transfer; subscriptions and Cargo domains do not transfer between accounts. No live handoff performed.

## M6 — Commerce

0/30 verified.

- [ ] `products.list` — List products and variants. [UI]
- [ ] `products.create` — Create physical or digital product. [DOC]
- [ ] `products.edit` — Set price stock and parcel details. [DOC]
- [ ] `products.variants` — Generate variants from attribute combinations. [DOC]
- [ ] `products.variant_edit` — Set variant-specific values. [DOC]
- [ ] `products.message` — Set digital fulfillment message and links. [DOC]
- [ ] `products.place` — Insert product purchase controls. [DOC]
- [ ] `products.purchase_link` — Link selected content to add-to-cart. [DOC]
- [ ] `cart.link` — Create view-cart link. [DOC]
- [ ] `cart.checkout` — Configure checkout fields and success handling. [UI]
- [ ] `orders.list` — List pending and completed orders. [UI]
- [ ] `orders.packing_list` — Download packing list. [DOC]
- [ ] `orders.label` — Buy and print a shipping label. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `orders.tracking` — Set shipment tracking details. [DOC]
- [ ] `orders.notify` — Send shipping confirmation. [DOC] · message
- [ ] `orders.refund` — Issue full or partial refund. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `orders.complete` — Mark an order complete. [DOC]
- [ ] `commerce.units` — Configure package measurement units. **IN PROGRESS** [UI] Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified.
- [ ] `commerce.stripe` — Connect payment provider Stripe. [UI] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `commerce.paypal` — Connect payment provider PayPal. [UI] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `commerce.shipping` — Configure free manual or Shippo shipping. [UI]
- [ ] `commerce.shipping_provider` — Connect Shippo account. [DOC] · account Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `commerce.taxes` — Configure regional tax rates. [UI]
- [ ] `commerce.email_templates` — Customize transactional message text. [DOC]
- [ ] `commerce.activate` — Purchase commerce activation. [DOC] · money Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `commerce.initialize` — Enter private commerce setup through Continue. [UI] · account Scope: Manually observed with explicit approval on the private test site; distinct from paid commerce activation. No MCP executor yet.
- [ ] `commerce.information` — Configure shop contact and address. **IN PROGRESS** [UI] · account Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified. Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `commerce.currency` — Set shop currency. **IN PROGRESS** [UI] · account Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified.
- [ ] `commerce.tax_identifiers` — Configure shipping and tax identifiers. **IN PROGRESS** [UI] · account Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified. Validation boundary: Do not enter genuine personal/payment information or enter binding agreements; documentation/UI inspection only where required.
- [ ] `cart.appearance` — Configure cart appearance. **IN PROGRESS** [UI] Scope: Typed native contract implemented; acceptance and limitations are being calibrated. Not yet verified.
