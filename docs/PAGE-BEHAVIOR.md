# Native homepage, pinning and overlay actions

These actions use Cargo's observed Pages menu and native settings panels. They share the action runner's three-way baselines, pending-write journal and independent reload verification. They change the private draft; they do not publish it.

## Homepage ownership

`pages.homepage` and `sets.homepage` use `target: {"viewport":"desktop"}` or `{"viewport":"mobile"}` and a native page/Set ID as `value`. Their baseline belongs to the site's viewport, not to an individual page. Both action names share that baseline, so switching from a page to a Set cannot bypass an intervening client edit. `expected` may be `null` when no explicit assignment exists; clearing a homepage is not exposed.

Reads inspect the native home icons and the checked Desktop & Mobile / Desktop / Mobile submenu choices. Assigning one viewport preserves the other viewport, including choosing Desktop & Mobile when the destination already owns the other viewport. Readback verifies both assignments. Set assignment requires an already-stacked Set: Cargo's automatic stacking side effect is not silently applied. Pinned and overlaid pages are rejected as homepage destinations.

## Page modes

`pinning.set` and `overlays.set` use a page target and boolean value. **Clicking Cargo's inactive Pin... or Overlay... entry activates it immediately.** Accordingly, flag reads inspect row icons without opening those entries. Settings reads refuse an inactive mode. Opening an already-active mode uses its existing icon.

Cargo replaces Pin with Overlay, or vice versa, when the corresponding context entry is clicked. The adapter refuses that implicit replacement. To switch modes, explicitly disable the existing mode and then enable the other in the same ordered action batch. Disabling an overlay uses Remove Overlay; it does not delete the page.

## Settings contracts

| Action | Supported properties | Boundary |
|---|---|---|
| `pinning.layout` | `adjustContents`, `fixed`, `overlayContents` booleans | Position is independently owned by `pinning.position`. |
| `pinning.position` | `top` or `bottom` | Observed alternative-placement indicator; native bottom write/no-op/top restore/no-op passed with 1/0/1/0 writes. |
| `pinning.breakpoints` | `desktop`, `mobile` booleans | At least one viewport must remain enabled; use `pinning.set:false` to unpin. |
| `overlays.open_rules` | `onLoad`, `closeOthers` booleans | Overlay must already be enabled. |
| `overlays.close_rules` | `clickout`, `navigation`, `selfClose`; numeric `delay` | Delay is conditional on Close self. Enabling happens before delay edits; restoration changes delay before disabling. Delay has local coverage, not native acceptance yet. |
| `overlays.transition` | `preset` | Actual observed values: `none`, `fade`, `glide-up`, `glide-left`, `slide-up`, `slide-left`, `slide-right`, `wipe-up`, `wipe-left`, `grow`, `shrink`, `rotate`. Variation and custom transitions are excluded. |

Partial property objects are supported. An existing managed property's set cannot silently expand or change: the action runner checks ownership before mutations. Use `cargo_actions_plan` and its local report to obtain current values for first-sync preconditions.

## Acceptance evidence

Authenticated observations live locally in `.local/ui-audit/page-behavior-panels.json`, `page-behavior-read-state.json` and `behavior-context-current.json`. The native MCP proof writes compact results to `.local/reports/page-behavior-proof.json`; homepage recovery is recorded in `.local/reports/homepage-recovery-proof.json`. Native Set stacking write/repeat/restore/repeat passed with 1/0/1/0 browser writes in `.local/reports/stack-proof.json`. Whole-site stacking remains gated.

Completed native checks: Pin enable/repeat, layout and visibility write/repeat/restore/repeat, and Pin disable; Overlay enable/repeat, opening/closing/Fade preset write/repeat/restore/repeat, and Overlay removal. The desktop-only homepage assignment recovered with zero duplicate writes and repeated as a no-op; the original combined homepage was restored and its journal acknowledged with zero duplicate writes. Context-menu options require a bounded 500ms hovered dwell before clicking: immediate clicks were observed but ignored by Cargo.

Regression coverage includes inactive reads making no settings clicks, refusal of implicit Pin/Overlay replacement, preservation of the other homepage viewport, shared page/Set action-runner ownership, and conditional delay ordering.

Cargo marks `adjustContents` as `required` when neither fixed nor overlay behavior
is active. This means enabled, not unavailable. The executor enables requested
replacement behaviors before disabling others, re-reads each control, rejects an
all-disabled result before clicking, and independently checks that unowned
behaviors did not change. Unknown native states still block. A pending save already
at its requested required-adjustment state recovers without another click.
