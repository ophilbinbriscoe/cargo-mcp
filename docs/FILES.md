# Native file library

`cargo_files_import` uploads files through Cargo's Images & Files interface. It
captures the native **Copy URL** result for ordinary files, or the original MP4
link from the page Images library for video. It verifies that identity after
opening a fresh editor page and records it by profile, native site ID and caller-supplied key.
It does not insert a widget, register a font or publish the site.

```json
{
  "version": 1,
  "siteId": "example-site",
  "files": [{"key": "document-v1", "path": "assets/document.pdf"}]
}
```

Paths resolve inside configured `workspaceRoot`. Manifests accept 1–25 files;
each file must contain 1 byte–250 MB. This is a local bound, not a promise about
Cargo's current account or format limits. Supported preflight extensions are
PDF, MP4, MP3, WOFF, WOFF2, OTF, TTF, TXT and ZIP. **Native acceptance currently
covers TXT, an original synthetic TTF and a small synthetic MP4.** MP4 import
uses the page Images library and keeps its original video identity separate
from Cargo’s generated thumbnail. Other formats remain pending native validation;
large-file transcoding and arbitrary codecs are not covered. See [native video](NATIVE-VIDEO.md).

Use `cargo_job_start` with `operation: "files-import"` for a background batch, or
add a `files` stage to an ordered workflow. Jobs snapshot manifest and file
bytes before execution. Status responses contain counts and a local report
path; captured URLs remain in the report. No agent is involved between uploads.

A key is permanently associated with its original file bytes. Repeating it
verifies the existing URL without uploading again; changed bytes require a new
key. The upload filename combines the key and a content digest. An existing
uncaptured filename blocks creation, preventing an uncertain operation from
quietly duplicating a file.

The registry records `preparing`, `uploading`, `captured` and `verified` checkpoints. Preparation can resume safely; the upload boundary is persisted immediately before file input submission. See [remote operations](REMOTE-OPERATIONS.md). A
captured URL can be verified and acknowledged after interruption. An upload
whose result was never captured blocks automatic retries; inspect the native
file list and local report before recovery. Do not erase the registry to retry.

`resolveManagedFile` is the internal generic identity resolver for downstream
native actions. It returns only a verified identity in the current profile and
native site; it performs no upload and assumes no project naming conventions.
