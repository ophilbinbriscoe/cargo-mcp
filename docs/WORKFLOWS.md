# Deterministic assembly workflows

Submit a single background job for composition → fonts → files → images → settings. The worker
performs each stage without an LLM call. Status responses contain counts and
local report paths; full content and DOM observations remain local.

```json
{
  "version": 1,
  "siteId": "my-site",
  "composition": "manifests/pages.json",
  "media": "manifests/images.json",
  "actions": "manifests/settings.json"
}
```

Paths resolve from configured `workspaceRoot`. Any stage may be omitted. Submit
through `cargo_job_start`:

```json
{
  "requestKey": "initial-assembly-v1",
  "operation": "workflow",
  "manifest": "manifests/workflow.json"
}
```

All stage schemas and source assets are validated before starting. The worker
uses snapshots of the JSON and asset bytes, so subsequent source edits cannot
change a queued or resumed job. A request key is immutable: reuse it to retrieve
the same job; use a new revision key for changed input. Stage-level conflicts,
preserved client edits and uncertain outcomes stop later stages. Resume uses
the existing page/image/action journals and rechecks earlier stages.

For image/text compositions, reserve empty image columns explicitly:

```json
{
  "version": 1,
  "siteId": "my-site",
  "pages": [{
    "key": "about",
    "title": "About",
    "columns": {"left": "", "right": "Approved copy"},
    "mediaSlots": ["left"]
  }]
}
```

Media and settings can target `{"pageKey":"about"}` instead of requiring the
agent to copy a generated Cargo ID. Images additionally require `"slot":"0"`
for left or `"slot":"1"` for right. The resolver checks the authenticated site
and completed page registry before acting. Duplicate resolved ownership is
rejected. Media-slot ownership cannot be changed on an existing managed page.

Native image imports use stable keys and immutable asset bytes/targets. They
preserve subsequent client replacements. Image replacement and arbitrary rich
layout reconciliation are separate capabilities, not implied by this workflow.
Composition remains one direct two-column component per managed page. Settings
that alter that structure can prevent later composition runs; keep structural
changes outside a recurring composition workflow unless supported explicitly.

Background operations also accept `media-import` on its own. Cancellation is
cooperative, at safe checkpoints; a current upload/save completes first. A hard
crash can leave a browser lock requiring inspection before resume. There are no
automatic purchase, publication, messaging or provider-enrollment stages.

The input workspace need not contain the MCP installation or its `.local` cache. Jobs validate source files inside `workspaceRoot`, then store complete snapshots under the installation's `.local/jobs/`. The worker's input root becomes its own job directory; browser profiles and reconciliation journals keep their original locations and identities. A regression removes the entire separate source workspace before executing all five staged manifests, proving that no live source-file dependency remains.

Native acceptance executed the complete example workflow through MCP: one page, one upload/insertion and two settings updates; the next job performed zero writes across all three stages. Normal status payloads remained about 1 KB. Evidence stays in `.local/reports/workflow-live-proof.json`.

Image actions can use `target.assetKey` alongside `pageKey`, resolving the captured upload identity without agent intervention. Rich-text stages use immutable empty `richSlots` reservations; these cannot overlap media slots. Whole-column formatting/link actions also require a rich reservation in a recurring composition workflow.

## Reserved rich text and widgets

The [rich-text example](../examples/rich-workflow.json) creates a managed page and then applies typed paragraphs, marks and links through a single background workflow. Reserve the target Column with `richSlots` so later composition runs preserve rich content.

For clocks or marquees, use `widgetSlots: {"left":"clock","right":"marquee"}` with empty text in those Columns, then use `clock.create` / `marquee.create` actions targeting the same `pageKey` and slot. See the burndown for each widget's native acceptance. Reservations are immutable and mutually exclusive with `mediaSlots` and `richSlots`. A workflow rejects a widget aimed at plain-text or differently typed content before starting browser mutations.

`cargo_capabilities({contract:"images.size"})` exposes both native-ID and managed-key target variants; `images.replace` also accepts an uploaded `assetKey` as its desired value. This keeps generated native IDs inside the local executor.

## Standalone pages and native video

The [video workflow](../examples/video-workflow.json) uses an ordinary standalone page and typed component actions. With `siteId: "example-site"` configured, create its page once:

```sh
npm run cli -- create-page video-example "Video example"
npm run cli -- job-start video-example-v1 workflow examples/video-workflow.json
```

The worker uploads the original synthetic MP4 fixture, creates a native Columns component, inserts a native video through `fileKey`, configures autoplay/mute/loop and reads it back. It resolves generated page and asset IDs locally. Poll the returned job ID with `job-status`; a new job request key can run the same manifests again to verify a no-op repeat. Reusing the original job key retrieves that job rather than starting another execution.

Video actions use standalone pages because the narrow composer has no video reservation model. Mixing video with a composition-owned page in the same workflow fails preflight. This example uses only package-local fixtures and has no dependency on a site repository or content inventory.

## Native gallery workflow

The [gallery example](../examples/gallery-workflow.json) composes one page with `gallerySlots`, uploads two small images using `placement: "library"`, then creates a native grid using their `assetKeys`. Upload-only targets omit a Column slot; they never drag an image into the page. The native workflow has passed creation, journal recovery and a zero-write repeat. Gallery type changes and exact-permutation reordering preserve the existing item source and captions. Freeform creation remains unsupported without explicit geometry.

Cargo saves computed gallery layout slots and creates additional runtime marquee nodes. Readers distinguish these generated layout details from authored content; unfamiliar attributes/structure remain a reason to stop.

Optional `files` points to a [file-library manifest](FILES.md) and runs after composition, before media and actions. Standalone background jobs accept `files-import`. File uploads capture native URLs under stable keys; they do not insert or register a widget/font automatically.

Optional `fonts` points to a [native font manifest](NATIVE-FONTS.md), running after composition and before files/media/actions. Font import snapshots WOFF bytes; later `fonts.select` actions resolve `fontKey` locally to the verified native font identity. The [generic font example](../examples/font-workflow.json) registers an original fixture and inventories available fonts without assuming a site's existing typeface.

Remote readiness retries run inside the worker without an agent round trip. See [remote operations](REMOTE-OPERATIONS.md) for waiting/deferred states, retry budgets and native creation jobs. Earlier completed stages are checked again using the same journals; uncertain submissions and preservation conflicts still stop the workflow.
