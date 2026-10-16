# Native MP4 video

Video authoring is a generic Cargo capability. It uses native `media-item`
components and Cargo's supported Code View editor, with saved-source and
independently rendered player verification. It does not embed an opaque HTML
video player or depend on a particular site's design.

## Supported contracts

- `cargo_files_import`: original MP4 uploads use Cargo's page Images panel on
  the verified editor entry page. Cargo generates a separate AVIF thumbnail;
  the importer captures the original MP4 URL and its video identity, never the
  thumbnail hash. Ordinary files still use the global Files panel.
- `video.insert`: insert into an empty explicit native Columns slot using
  `{assetId}` or `{fileKey}`. Creation never replaces existing content. A
  `fileKey` resolves a verified upload in the same profile/site locally.
- `video.settings`: manage the complete `{autoplay, muted, loop}` property set.
  Autoplay requires muted audio. Other attributes, captions, neighboring
  components and content remain unchanged.
- `video.read`: read the native identity, playback attributes and original MP4
  URL into the local action report. The MCP response remains compact.

Targets use `pageId` or a verified `pageKey`, an explicit `componentId` identifying
an existing direct native `column-set`, and a slot from `0` through `11`.
Unambiguous legacy two-column targets remain supported. Video actions are
rejected on pages owned by a recurring narrow composition workflow; use
standalone pages and native component actions.

For a complete example, create a blank native page with request key
`video-example`, then submit `examples/video-workflow.json` using
`cargo_job_start` with operation `workflow`. The worker snapshots the original
synthetic MP4 and runs upload, Columns creation, insertion and playback changes
locally. `cargo_job_status` returns bounded progress. No agent must transfer
native file IDs or perform individual editor actions.

## Integrity and recovery

The file registry journals upload intent before submission and captures the
native original URL before verification. A successful repeat reuses that
identity. An upload with no captured identity blocks rather than uploading
again. Video insertion uses the action runner's durable pending journal and
create-only ownership. Client content in an occupied slot is never replaced.

Before a video mutation, the driver verifies the asset is an actual native MP4
in the target or verified entry-page media library, rereads the saved page
source, and checks it has not changed. It patches only the selected native
component. After saving it verifies unchanged neighboring source, then opens
an independent editor page and verifies a real video player with the expected
MP4 source identity and playback flags. A post-write verification failure is
latched; later matching source alone cannot silently clear it.

## Validation boundary

Native calibration uses the original one-second silent H.264 blue-frame fixture
in `test/fixtures/mcp-video.mp4`. This proves the observed MP4 upload path, not
large-file transcoding, arbitrary codecs, audio tracks, or third-party embeds.

Cargo's native menu exposes Default Controls and Poster. Their persisted
semantics were not established in this checkpoint; these fields are deliberately
absent from the executable video contract. There is no guessed `browser-default`
or poster source mapping. Vimeo/YouTube insertion and native video replacement
are also outside this implementation.

Focused Chromium fixtures cover different video/thumbnail hashes, duplicate or
mismatched original links, occupied-slot refusal, multiple native components,
caption/attribute preservation, source drift, real-player identity, and latched
post-save readback interruption. Live acceptance reports stay in ignored
`.local/reports/`; catalog status records only demonstrated native outcomes.

The actual MCP acceptance workflow completed with three browser writes (one
upload, one native insertion, one playback update); the full workflow repeat
made zero writes. Playback restoration made one write and its repeat made zero.
An explicit `video.read` succeeded without writes. The standalone MP4
upload acceptance test also passed one write followed by a zero-write repeat. Native
verification confirmed the rendered source identity and all three playback
flags, with saved neighboring source unchanged.
