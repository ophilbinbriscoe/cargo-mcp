# Native page and Set lifecycle

`cargo_create_page` and `cargo_create_set` accept `{ "requestKey": "stable-key", "title": "Draft title" }`. Page creation produces a blank native page, without imposing Columns, a template or a content schema. Set creation produces an empty native Set. Both operate only on the verified private target site and capture Cargo's generated identity before naming the item.

The request key is immutable. Repeating it returns the same current native item without creating another or overwriting later client title/content changes. A crash after creation but before identity capture blocks automatic retry; a captured identity resumes only if the initial/requested title is still known. Missing or changed-type items are never silently replaced. Full reports and checkpoints remain local; tool responses contain only identity, status, counters and report paths.

The generic New Page UI is shared with the existing native composition adapter. Standalone blank-page creation passed actual MCP creation/reuse with 2/0 browser writes (creation plus naming), along with fixture failure/recovery coverage. A separate explicit content action is required to author its body. Native Set creation and page duplication already passed native acceptance.

Tree actions enumerate the full virtualized Pages list, preserve native IDs and validate parent/order changes. `sets.stack` now passed native write/no-op/restore/no-op. Its visible menu option needs a short hovered dwell before clicking; early rendered options ignored immediate clicks during calibration. `pages.stack_site` remains gated until separately validated.

Page creation does not automatically register a two-column composition. Content may be authored through independent supported native operations; later source or layout changes are never an implicit side effect of repeating creation.
