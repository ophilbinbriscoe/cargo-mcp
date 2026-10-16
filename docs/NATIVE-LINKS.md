# Native Page and Set links

`links.page` is a whole-column semantic link action for supported rich text. It uses the same link baseline as external/email/removal actions, so a changed client destination cannot be bypassed by changing the action name.

```json
{
  "key": "navigation-link",
  "action": "links.page",
  "target": { "pageId": "P123", "slot": "0" },
  "expected": { "link": null },
  "value": {
    "link": { "href": "observed-native-slug", "newTab": false, "navigation": "page" }
  }
}
```

Use an actual relative slug from `links.destinations`, a read-only action with the same page/slot target. It inspects Cargo's native Link to Page dropdown and returns Page and Set `{href,title}` options to the local report. It requires nonempty selectable text. Slugs are never generated from titles. The writer checks all requested native destinations against that current inventory before using the supported Code View editor to patch only the managed Column.

Cargo's native menu emitted `<a href="observed-native-slug" rel="history">…</a>` during authenticated calibration. The codec preserves that semantic form while retaining neighboring source and all other run formatting. Mixed links refuse whole-column replacement. Unsupported `rel` combinations, targets, absolute URLs and traversal paths refuse native-page semantics. Removing a native link uses `links.remove` or a null link and retains exact destination preconditions.

The native UI calibration was restored exactly. Codec, destination-inventory and source-preservation fixture tests pass. Actual MCP native Set-link write/no-op/remove/no-op passed with 1/0/1/0 browser writes, and destination inventory read made zero writes. The Link toolbar’s observed `button-state="available"` is awaited after text selection before opening its menu. Scroll-to-page and other Navigate functions are separate behaviors and are not inferred from `rel="history"`.
