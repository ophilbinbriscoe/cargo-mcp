# Remote readiness and durable execution

Cargo owns its dashboard, editor and save timing. The MCP separates preparation,
submission and confirmation instead of treating a timeout as proof of failure.
The executor observes readiness locally; no agent call is required between polls,
workflow stages or safe retries.

## Readiness and creation boundaries

Dashboard inventory waits for complete, unique identities and two matching
observations, with bounded backoff (100 ms up to 1 second; 45 seconds by default).
Creation waits for one new hydrated identity within that same submission attempt.
Editor navigation also uses bounded readiness checks. Authentication failure,
changed accounts, unsupported structure and preservation conflicts still block.

Creation journals record `preparing` before opening menus, then `submitted`
immediately before the native mutation. Uploads similarly move from `preparing`
to `uploading` immediately before handing bytes to the input. Existing font/style
journals retain their corresponding preparation/submission phases.

- A recognized readiness failure before submission returns `pending` with
  `retryable: true`. It can be retried without inventing a new request key.
- A captured identity can resume confirmation against that identity. It cannot
  create a replacement if the original is missing.
- Submission without a captured identity returns `blocked`, `needs_review`.
  An ambiguous click timeout is never automatically resubmitted.
- Legacy `creating`, `pending` and `uploading` journals without identities stay
  blocked. The absence of an ID does not prove that no remote mutation occurred.
- Known preservation failures remain latched. Retry does not acknowledge drift.

Direct tools return bounded pending or blocked results. They do not create a
background worker implicitly. Generic mutation errors are not classified as
retryable simply because they contain the word “timeout.”

## Job lifecycle

Use `cargo_job_start` for long operations. A worker makes up to six attempts per
start/resume, retrying **only** explicit `pending` / `retryable: true` results.
Between attempts it enters `waiting`, exposes `nextAttemptAt`, and backs off for
5, 10, 20, 40 and 60 seconds. An attempt's own navigation/verification waits are
additional; these are not a total wall-clock deadline.

The operation closes its browser and releases the profile lock before backoff.
The job retains its worker lease, preventing another resume from running beside
it. Cancellation is checked during backoff at most every second and at existing
safe execution checkpoints. An in-flight save/setup must finish first.

If remote readiness remains pending after the budget, the job becomes `deferred`.
`cargo_job_resume` gives it another bounded attempt budget using the same immutable
snapshots, request keys and journals. No worker runs while deferred. A crashed
worker becomes `interrupted`; it requires explicit resume, not an automatic process
restart. Browser locks are never erased automatically.

Other terminal states remain `succeeded`, `conflicts`, `failed` and `cancelled`.
`attempts` counts executions across resumes. The compact result describes the
latest attempt; its write count is not a cumulative count across retries. Local
reports and identity journals retain execution evidence.

## Native creation jobs

Alongside existing batch operations, jobs accept `create-site`, `duplicate-site`,
`create-page`, `create-set` and `duplicate-page`. Their manifests contain the same
request fields as the direct tools:

```json
{
  "version": 1,
  "siteId": "example-site",
  "request": {"requestKey": "page-about", "title": "About"}
}
```

```json
{
  "requestKey": "create-about-job-v1",
  "operation": "create-page",
  "manifest": "manifests/create-about.json"
}
```

The outer request key identifies the immutable job; the inner request key
identifies the native creation across jobs. `siteId` must match configuration.
Page/Set jobs require a verified `nativeTarget`; site creation jobs do not.
All require Cargo mode. Creation manifests are limited to 10 KB and reject
unknown fields before starting a worker.

| Operation | `request` fields |
|---|---|
| `create-site` | `requestKey` |
| `duplicate-site` | `requestKey`, numeric-string `sourceSiteId` |
| `create-page`, `create-set` | `requestKey`, `title` |
| `duplicate-page` | `requestKey`, `title`, native `sourceId` |

These jobs use the existing generic authoring functions. They do not change a
site's design, convert arbitrary HTML or depend on a particular deployment.
Read [validation](VALIDATION.md) for executed checks and live acceptance limits.
