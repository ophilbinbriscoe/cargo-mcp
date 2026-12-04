# Cargo MCP

A local MCP server for batch authoring private Cargo sites through the Cargo editor. It supports site and page creation, text, components, media, fonts, typed editor actions, and durable background jobs. It does not need a model API key or a separate site repository.

Support is scoped to the documented actions; arbitrary layouts, publishing, and commerce enrollment are not covered by the verified workflow. Use `cargo_capabilities` for current contracts and [BURNDOWN.md](BURNDOWN.md) for validation status.

## Install and sign in

Requires Node 22+ and pnpm 11.25.0. From the project directory:

```sh
pnpm install --frozen-lockfile
pnpm run browser:install
cp examples/cargo.config.json config.local.json
pnpm run login
```

Sign in to Cargo in the dedicated browser window, then press Enter in the terminal. The saved profile is separate from your personal browser; later operations run headlessly.

Example configurations use `workspaceRoot: "."`, so manifests and assets resolve within this project. Set an explicit workspace root if your inputs live elsewhere.

## Connect an MCP client

Add this stdio configuration to your client, replacing the paths with absolute paths to this checkout:

```json
{
  "mcpServers": {
    "cargo-local": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/cargo-mcp/src/server.mjs"],
      "env": {
        "CARGO_MCP_CONFIG": "/ABSOLUTE/PATH/cargo-mcp/config.local.json"
      }
    }
  }
}
```

Use your client's tool discovery for signatures. `cargo_status` reports configured capabilities; it does not check whether the saved session is still authenticated.

## Create a private draft

```sh
pnpm cli create-site my-draft-request
```

Keep the request key stable when retrying: it identifies the created site and prevents duplicate creation. Set `nativeTarget` in `config.local.json` to that key for subsequent native operations. The registry records the account and site identity; an uncertain creation stops rather than creating or adopting another site. Cargo-generated subdomains are supported; custom-domain dashboard behavior has not been calibrated.

## Work with pages

For existing plain-text pages, copy `examples/native-text.config.json` to `config.local.json`, set `nativeTarget`, and use `examples/native-text.manifest.json` as a starting point. Replace the placeholder with the actual Cargo page ID. This interface requires one direct, non-nested two-column component; rich content inside a selected text field is rejected.

```sh
pnpm cli plan path/to/native-text.manifest.json
pnpm cli reconcile path/to/native-text.manifest.json
pnpm cli pull path/to/native-text.manifest.json
```

`plan` previews changes; `reconcile` applies safe changes; `pull` exports remote-only changes to a new manifest in `.local/reports/`. The first sync treats differing existing content as a conflict. Later syncs preserve remote-only edits and stop when both sides changed. Reconcile the exported manifest to adopt remote changes. Use a quiet editing window: browser writes cannot be atomic with another person's edits.

To create managed pages with initial text and a two-column layout, use `examples/compose.manifest.json`:

```sh
pnpm cli compose path/to/compose.manifest.json
pnpm cli compose-pull path/to/compose.manifest.json
```

Keep page keys stable. Composition owns one two-column layout per managed page; its baseline is separate from the text-reconciliation interface, so use one interface per page. For richer content, identified components, imports, and ordered background jobs, see [workflow examples](docs/WORKFLOWS.md) and [native component actions](docs/NATIVE-COMPONENTS.md).

## Long-running work and recovery

Use `cargo_job_start` for long batches and `cargo_job_status`, `cargo_job_cancel`, or `cargo_job_resume` with the returned job ID. Jobs snapshot their inputs, survive server restarts, and cancel at safe checkpoints. See [remote operations](docs/REMOTE-OPERATIONS.md) for retry and recovery behavior.

Browser profiles, site registries, baselines, journals, and reports are stored in the ignored `.local/` directory. Reports can contain private content. Keep these files: deleting registries or journals can remove duplicate protection and recovery information. After an interruption, retry with the same configuration and request keys; do not blindly repeat uncertain writes.

A hard crash can leave `operation.lock` behind. Before removing a stale lock, verify that its recorded process and associated Chromium are no longer running. Never remove a live lock.

## Test locally

```sh
pnpm run check
```

This runs unit tests and browser tests against local fixtures; it does not create real Cargo sites. To try the fixture manually, start it in one terminal:

```sh
pnpm run fixture
```

Then, in another terminal:

```sh
CARGO_MCP_CONFIG=examples/fixture.config.json pnpm cli plan examples/demo.manifest.json
CARGO_MCP_CONFIG=examples/fixture.config.json pnpm cli reconcile examples/demo.manifest.json
```

The fixture is not Cargo. See [validation evidence](docs/VALIDATION.md) for live-tested scope and [calibration](docs/CALIBRATION.md) for remaining limitations.

## Reference

- [Action contracts](docs/ACTIONS.md) and [workflow examples](docs/WORKFLOWS.md)
- [Media files](docs/FILES.md), [fonts](docs/NATIVE-FONTS.md), [styles](docs/NATIVE-STYLES.md), and [video](docs/NATIVE-VIDEO.md)
- [Collaborator handoff](docs/HANDOFF.md) and [remote operations](docs/REMOTE-OPERATIONS.md)
- [Specification](SPEC.md), [action catalog](action-catalog.json), and [validation status](BURNDOWN.md)
