# Site handoff and collaborator access

Investigated 2026-10-16. Cargo's [official handoff FAQ](https://cargo.site/docs/thumbnail-index)
(section “I made a site for my client…”) recommends inviting the client as an Admin.
[Roles and permissions](https://docs.cargo.site/collaborating) grants Admins the
creator's capabilities. Neither source establishes a separate primary-owner
reassignment command. The inspected dashboard/Users menus expose no such command.

Subscriptions are user-specific and cannot transfer. The FAQ describes a separate
billing transition for an already-paid site, after the original subscription ends.
Cargo-purchased domains cannot transfer between Cargo users. This MCP does not
cancel subscriptions, reconnect domains, purchase anything, or remove the source
account as part of handoff. A private unpaid dummy site can use the Admin access
path without treating it as a billing or primary-ownership transfer.

## Interfaces

| Tool | Purpose | Validation boundary |
|---|---|---|
| `cargo_collaborators_list` | Read member email identities, displayed roles, pending invitations and locked controls for a native site ID. | Native read-only MCP proof; pending/display-name variants tested locally. Maximum 200 rows. |
| `cargo_handoff_plan` | Read account/site identity and recipient membership; propose an Admin invitation, role promotion, or recipient-access confirmation. | Read-only; no email or access changes. |
| `cargo_invite_collaborator` | Send one invitation with an explicit role. | Fixture-tested mutation; unsent form prepared natively, live submission deliberately untested. |
| `cargo_set_collaborator_role` | Change an existing unlocked member's role using an observed old-role precondition. | Fixture-tested mutation; live role changes deliberately untested. |

These are standalone tools, not draft-sync actions. An invitation sends email and
requires explicit user authorization. Planning does not authorize execution.
The tools deliberately do not expose a fictitious `sites.transfer` operation.
The `sites.handoff` capability is an access-handoff planner, not proof of primary
ownership migration. `collaborators.remove` remains outside this scope.

## Example workflow

Read-only plan:

```json
{"nativeSiteId":"123456","recipientEmail":"client@example.invalid"}
```

Call `cargo_handoff_plan` with that input. Its compact response contains the actual
site identity, authenticated `accountHash`, recipient state, next operation and
billing/ownership boundaries. Review the exact recipient and account before using
the mutation tools. Example invitation input (never an executable credential):

```json
{
  "nativeSiteId":"123456",
  "recipientEmail":"client@example.invalid",
  "role":"admin",
  "requestKey":"client-admin-access-01",
  "expectedAccountHash":"<accountHash returned by the plan>"
}
```

For `cargo_set_collaborator_role`, also supply `expectedRole` from a fresh plan.
The authenticated account's own role and Cargo-locked rows cannot be changed.
Existing recipients are never silently reinvited or promoted by the invite tool.
A matching existing role is a no-op. Listing an Admin role does **not** prove email
delivery, acceptance, or successful login by the recipient; confirm their access
separately. The source account remains a collaborator.

## Remote timing and recovery

The adapter waits for dashboard/member hydration, recipient validation and role
selection. Readiness is established by matching consecutive observations, not by
assuming a fixed sleep was long enough. Transient observation failures back off
from 100ms to a maximum of 1s within the same deadline; identity/validation failures
stop immediately. Incomplete member rows are allowed to finish loading.

Optional configuration: `remoteTimeoutMs` defaults to 45000 (1–300 seconds) for
remote observations and dashboard browser waits. `operationTimeoutMs` defaults to
180000 (1–600 seconds) for the **complete handoff operation**, shared across all
its steps; it does not reset on retry within that call. Even a hung observation
promise reaches this cutoff. Browser cleanup and lock release follow the cutoff.
Other existing operation families retain their own operation budgets; the shared
observation helper enforces each supplied observation deadline. `timeoutMs` remains
the separate fixture/binding setting.

A deadline produces pending/uncertain status, never assumed success. The adapter
checks the budget before submission and after the journal checkpoint, closes its
browser on exit, and never retries a mutation automatically. An already-dispatched
remote request cannot be cancelled or rolled back by a local timer.
 The role control is a native press-menu. Its public UI component ignores pointer-up
for the first 150ms; the adapter waits past that guard and verifies the selected
role. Recipient autocomplete is checked before submission so it cannot silently
append to the reviewed address.
Preparation is local form state. The journal is persisted before the invitation
or role-change submission boundary. Post-submit verification reopens the dashboard
Users panel and observes the desired role, preserving unrelated members.

Retry with exactly the same request key and input. An uncertain submission only
observes current state; it never automatically sends another email or repeats a
role mutation. A new key cannot bypass an unresolved operation for the same
site/recipient. Changed intent, account, old role, locked controls or preservation
failures stop the operation. A `pending` result is not success. If the desired row
never appears, manual review is required rather than automatic resubmission.

The profile lock serializes operations. The private local journal is stored under
`.local/access/<profile>.json`, with hashed recipient/member addresses and account
identity. Retain it to preserve retry protection. List responses contain member
emails because they are the native targeting identity; do not publish those outputs.

## Evidence

`test/handoff.test.mjs` covers identity/precondition checks, stable-key reuse,
unknown outcomes, observation-only recovery, concurrent changes, preservation and
invalid inputs. `test/handoff-browser.test.mjs` tests the observed DOM controls in
isolated Chromium with network requests blocked. Local fixtures do not prove
Cargo's invitation delivery or recipient acceptance.

Live inspection used only the existing authenticated dedicated browser, the Users
panel, and an unsent form with a reserved `example.invalid` address. No invitation,
member-role mutation, billing change, domain operation or transfer was submitted.

The public UI code was inspected to explain menu timing and pending-member DOM:
[Users component](https://build.cargo.site/u/a2b1f5/static/chunks/editors-window-ZF3HINBD.js)
and [menu component](https://build.cargo.site/u/a2b1f5/static/chunks/chunk-KTM2KNQF.js).
These versioned URLs are observation evidence, not runtime dependencies. The adapter
uses rendered controls only; it neither calls private endpoints nor reads app stores.
