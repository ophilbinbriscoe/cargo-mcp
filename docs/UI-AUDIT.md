# Authenticated Cargo UI audit

Observed 2026-10-15 in the authorized dummy account, using a dedicated Playwright Chromium profile. This is a bounded survey of visible controls, not a claim that every action has been exercised or automated. Native editor evidence comes from `https://1017302.cargo.site/edit/L3482832595` and calibration page `https://1017302.cargo.site/edit/F1464785199`; dashboard evidence comes from `https://cargo.site/`.

Sanitized local observations are under `.local/ui-audit/`. They contain visible labels and control attributes, not cookies, authentication storage or passwords. Menus and controls may change; an observed label is not a persistence guarantee.

| Surface / menu path | Observed actions or controls | Evidence |
|---|---|---|
| Dashboard | Templates, All, folders, add-folder control, profile, site cards | `dashboard.json` |
| Dashboard → site menu | Edit, Duplicate, Add a Domain, Add to folder, Copy Link, Users, Move to Trash | Authenticated menu readback; site identity via `s-id` / `s-url` |
| Editor → Pages → add | New Page, New Set, Stack Pages, Delete All Pages | `page-add.json` |
| Editor → Pages → page context | Duplicate, Pin, Overlay, Settings, Set as Homepage, Delete, Copy, Direct Link | `page-context.json` |
| Page Settings | Hide Page, tags, thumbnail upload/library, Set a password | `page-settings.json` |
| Editor → Add | Columns, Gallery, Thumbnail Index, Video Embed, Button, More | `add-menu.json` |
| Editor → Add → More | Lorem Ipsum, Placeholder Images, Horizontal Rule, Backdrop, Flying Object, Audio Player, Icon, Clock, Product | `add-more.json` |
| Default Page Settings | Width, padding, 100% height, text alignment, inset, More Options | `default-page-settings.json` |
| Local Page Settings | Width, padding, 100% height, alignment, inset, page/content backgrounds, border, shadow, layering effects | `local-page-settings.json` |
| Text Styles | Bodycopy, Heading 1/2, Caption, New Style, font, size, line height, letter spacing, weight, variable-font axes, More Options | `text-styles.json` |
| Site Settings | Image Settings, Quick View Settings, Active Link, Horizontal Rule, Site Border, Color Filter, Site Background, CSS / HTML, Spelling & Grammar | `site-settings-loaded.json` |
| Backdrop | Wallpaper, Gradient, Parallax, Slitscan, Ripple, Morph, Pixelation, Kaleidoscope, Refraction, Polygons, Halftone, Video | `backdrop.json` |
| Editor toolbar | Images & Files, Code View, Preview Draft, Publish Settings, Commerce, Users, Assistant; contextual text/link/alignment/media controls | `editor.json`, `pages-menu.json` |

Publish, payment, domain purchase, collaborator invitations and destructive actions were not exercised. Commerce and Users received a deeper panel survey below; no purchases or invitations were submitted. Some toolbar commands are selection-dependent; presence does not imply availability in the current selection.

## Native workflow observations

- **Page creation:** Pages → add → New Page immediately navigates to a generated native page ID and opens an inline title input. The page tree exposes `data-id` and `data-parent`; its list is virtualized, so a DOM-only row count is not a complete large-site inventory. Creation captures the navigation ID rather than assuming the requested key is a Cargo ID.
- **Initial title:** the new-page input is scoped to its captured row identity. Initial naming and later renaming are separate capabilities. Ordinary page title click/double-click was not sufficient to establish a reliable rename workflow, and the MVP does not guess one.
- **Columns insertion:** on a blank native page, Add → Columns emits a real `column-set` with two `column-unit` slots, `0` and `1`, and default gutter `1`. Evidence: `columns-insert.json`. Existing column widths, gutters, mobile rules and arbitrary nested layouts have not been automated.
- **Plain-text persistence:** text-only native columns accept ordinary UI editing; Cargo requires a trusted editor transaction after fill. The driver verifies an independent editor load and a subsequent readback. It rejects rich markup or unsupported structures rather than flattening them.
- **Identity / interrupted actions:** a generated ID is checkpointed as soon as navigation exposes it. Missing capture blocks automatic recreation. A captured page with unresolved title save blocks until inspected. An interrupted Columns insertion is read back; the driver never blindly inserts a second component.

The first calibration page is intentionally retained in the private dummy draft as evidence. Additional proof pages are recorded in local composition state and reports. None are published; all contain synthetic calibration content.

## Coverage boundary

The public documentation catalog/spec and this UI survey complement each other. Documentation may describe controls absent from this template, selection, device or subscription state. No undocumented private endpoint is treated as a public API. Remaining actions require their own validated UI contracts, normalization, conflict semantics and native reload tests before their capability status can become implemented.

## Additional panel survey

The follow-up survey inspected these surfaces without submitting configuration changes:

| Surface | Observed controls | Local evidence |
|---|---|---|
| Publish Settings | Publish changes, Make public, Add domain, Site Name, Cargo URL, favicon, preview image, description, meta tags, Contact Form, Make Private, password protection | `deep-publish.json` |
| Users | Editor role dropdown, Invite, existing Admin membership | `deep-users.json` |
| Code View | HTML and CSS views; Update control | `deep-code.json` |
| Profile menu | Account Settings, Assistant, Information, Trash, Logout | `deep-profile-menu.json` |
| Account | Name, email, backup email, password | `account-account.json` |
| Subscriptions / Domains / Invoices | Purchase instructions, Buy new domain, empty invoices; no purchased-state controls available | `account-subscriptions.json`, `account-domain-names.json`, `account-invoices.json` |
| Appearance | Auto, Light, Dark | `account-appearance.json` |
| Media effects | Rotation, Border, Drop Shadow, Blink, Eyeroll, Draggable | `deep-mediaoptions.json` |
| Images & Files | Upload, Library, Files | `deep-Images-&-Files.json` |
| Page Options | Flying Object, Clock | `deep-Page-Options.json` |
| Commerce → Products | New Product; empty product inventory | `commerce-approved.json` |
| Commerce → Orders | Search, Pending / Completed, 30-day / 90-day / year / custom date range; empty orders | `commerce-orders.json` |
| Commerce → Settings | Information, Payment Providers, Shipping, Taxes, Checkout Customizations | `commerce-settings-loaded.json` |

**Commerce transition:** automatic approval review initially rejected Continue because it could alter commerce state. The user explicitly authorized that one transition on the private test site. After clicking Continue, the UI reported Commerce in **trial mode** and required a subscription to accept actual payments. No subscription, payment provider connection, purchase, order, invitation or customer message was submitted. Entering trial setup is cataloged separately from paid activation and is not an implemented MCP tool.

Settings exposed shop contact/address fields, currency, measurement units, shipping method (manual/free/Shippo), tax identifiers/rates and cart appearance (Light/Dark/Auto). Checkout also exposed required Terms & Conditions, customer notes, custom success message/page, required phone number and Right of withdrawal controls. Detailed controls are recorded in the `commerce-setting-*.json` observations. Country/currency option lists are configuration values, not separate user-action families.

Selection-dependent text/link menus did not open reliably during this read-only pass; their detailed behavior remains documentation evidence. Empty commerce/account states cannot establish order fulfillment, refund or purchased-subscription workflows. Page rename remains documented but uncalibrated. Cargo Assistant's entry point was observed, but submitting a prompt was not exercised.

## Authoring calibration follow-up

- Existing page renaming works after selecting the page and then double-clicking its `.title span`; double-clicking an unselected row can merely select it. The native inline input and independent editor title readback are now calibrated.
- Default and local layout controls expose distinct IDs. Default layout ownership is site-wide even when opened from a particular page; the action engine canonicalizes these aliases.
- The authenticated dashboard's All anchor sits inside role-button ancestors. Chromium's accessibility lookup can omit the nested link, so dashboard readiness now uses its observed `#all-button a[href="/"][aria-current="page"]` surface plus profile and loaded inventory checks.
- Native Set creation exposes a generated ID on the newly editable row. Set/page duplicate creation journals capture that identity before naming or reuse. Sets use `.set-drag-handle-inner`; expansion changes the rendered virtual rows.
- Reordering/nesting uses native pointer drag and observed drop indicators. A complete tree read verifies parent IDs, sibling anchors, descendants and unchanged neighbors afterward. Current mutation scope requires visible endpoints; inventory itself traverses virtualized rows and expands nested Sets.
- Stack Pages controls were visible, but calibrated clicks did not survive an independent editor reload. Mutation remains disabled pending a reliable transaction; visibility of the control is not proof of write support.
- Spelling & Grammar is a direct checkbox label, not an expandable settings section. A calibration reader originally clicked it; the path was corrected, its observed original value restored/adopted, and repeated read-only behavior received a Chromium regression test.
- Several visual menus wrap native `select` elements that are hidden. The driver uses the observed native select/change control and verifies persistence rather than assuming the rendered dropdown text is a writable input.

The dummy site contains additional managed Sets, a duplicated page and calibration pages. These are retained as identity/recovery evidence; no live client site was edited.

## Native page behavior and navigation calibration

- Page context → Set as Homepage has Desktop & Mobile / Desktop / Mobile checkboxes. Page/Set home icons alone do not identify the viewport; inspect checked submenu choices. Escape may close Pages as well as the context menu, so each candidate is reopened from a fresh full tree. Context options can render before their pointer behavior settles: calibration captured ignored immediate clicks. A single 500ms hover dwell before clicking the visible option passed independent reload. No write retries are hidden in this gesture.
- Set context → Stack Pages passed write/repeat/restore/repeat after that calibrated gesture. Whole-site stacking has not been validated.
- Inactive Pin... and Overlay... entries immediately enable their respective mode. They are writes, not inspection routes. Settings inspection uses an existing native row icon and refuses inactive modes. Pin and Overlay replace one another in Cargo; the adapter requires explicit disable before switching.
- Pin settings: Adjust other contents / Fix in place / Overlay other contents and desktop/mobile visibility are verified. `.pin-ui-area[pin-position]` exposes top/bottom. Hovering `.unpinned-page .pin-indicator` showed “Pin at the bottom” when current position was top; separate pinning.position automation passed native bottom write/no-op/top restore/no-op.
- The Link toolbar requires a text selection. `select[name="internal_page"]` lists actual Page and Set relative slugs and `display-text` titles. A native Set selection emitted `<a href="observed-set-slug" rel="history">…</a>`, with the initial source restored exactly afterward. Slugs must come from this observed inventory, never title slugification. Evidence: `.local/ui-audit/link-menu.json`, `link-native-set-source.json`.

## Font and file upload entry controls

Read-only authenticated survey, with no file upload or agreement accepted:

- Images & Files → `.uiWindow[window-name="media"] input#file` is a hidden multiple-file input with no `accept` attribute. Files is `button.files-button`; it opens `.uiWindow.files[window-name="library"] [collection="files"]`. The initial inventory was empty. Evidence: `.local/ui-audit/files-entry.json`, `files-list.json`.
- Text Styles → `button.font-preview` → Custom → `.custom-add` opens `.uiWindow[window-name="custom-font-wizard"]`. Its `input#file` also allows multiple files without `accept`; a Files button and an embed-code textarea (`maxlength=1200`) are present. Cancel and OK are explicit controls; OK starts disabled. No personal/payment fields or agreement controls were visible. Font upload/registration is a separate native operation from general Files storage. Evidence: `.local/ui-audit/font-chooser.json`, `font-custom.json`, `font-add.json`.

## Font registration and source identity (native private draft)

Text Styles → font preview → Custom → Add Fonts opens `.uiWindow[window-name="custom-font-wizard"]`. Its hidden file input accepts a WOFF file, produces a local WOFF/name/size preview and enables OK. Closing that staged preview before OK produced no file in the native Files library. The original synthetic TTF was accepted by the general Files uploader but ignored by this font wizard, with OK remaining disabled. WOFF registration through OK succeeded and left the selected text style unchanged.

The registered original font appears as a custom variant with `data-name="MCP Fixture Regular"`, `data-selector="MCP Fixture Regular"` and normalized family `M C P Fixture`. Its `iframe.custompreview` contains an ordinary `CSSRule.FONT_FACE_RULE` with a public `freight.cargo.site` WOFF source. This rendered CSS source provides a stronger identity than reusable family/display names. Inspecting it requires no private API or document mutation.

Font variants sharing `data-selector` were observed for variable-width presets and some named weights. Selection therefore matches complete font-definition CSS and custom source identity. An active custom variant may hydrate after the picker becomes visible; waiting for an attached active variant resolves that observed race. Native selection/repeat/restoration/repeat passed through MCP with 1/0/1/0 writes, with font size, line height and letter spacing preserved.

Evidence: `.local/ui-audit/font-woff-preview.json`, `font-after-registration.json`, `font-source.json`, and `.local/reports/font-select-proof.json`. Subsequent end-to-end native acceptance passed: WOFF import/repeat 1/0, then managed-font-key selection/repeat/restoration/repeat 1/0/1/0. The source URL and byte hash survived independent reload. Evidence: `.local/reports/font-import-native-proof.json`.

## Admin-access handoff inspection (2026-10-16)

Dashboard site menu → Users exposes `.uiWindow[window-name="editors"]`,
`.user:not(.editable)` member rows, `.email-printed` identities and
`.user-role-button` controls. The current account's Admin control is disabled.
The unsent invitation uses `.user.editable [contenteditable="true"]`, an Editor
default, and an Invite submit button. Role options Admin/Editor/Viewer appear in
`.menu-ui label[type="checkbox"] .checkbox-label` during the native press-menu.
No primary-ownership transfer command appeared in these inspected menus.

Cargo's current official FAQ prescribes Admin collaboration for client handoff;
see [HANDOFF.md](HANDOFF.md) for account/subscription/domain distinctions and test
boundaries. No live invitation or member-role change was submitted.

The native unsent Admin invitation form was prepared with a reserved
`example.invalid` address, then discarded by reloading the dashboard; membership
was unchanged and browser writes were zero. Public UI source explains a 150ms
menu pointer-up guard. It also establishes pending rows without a role button and
display-name rows carrying email in `title`; these variants are fixture-tested.
