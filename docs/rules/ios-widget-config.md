# ios/widget-config

Severity: error. Applies to projects that contain a WidgetKit extension (an `Info.plist` that declares `com.apple.widgetkit-extension`). Skipped otherwise.

## What it catches

A widget that reads shared app data but is not wired to it. A widget that reads no shared data (a launcher or shortcut widget) passes with a note.

| Code | Check |
| --- | --- |
| WIDGET-NO-APP-GROUP | The widget `.entitlements` file has no `com.apple.security.application-groups` entry. |
| APP-NO-APP-GROUP | The app `.entitlements` file has no App Group. |
| GROUP-MISMATCH | The app and the widget declare App Groups, but no group is in both. |
| GROUP-NOT-IN-ENTITLEMENTS | A `"group.…"` string literal in Swift, Objective-C or JS code is not one of the groups shared by both entitlements files. |
| WIDGET-NOT-READING-GROUP | The widget code never uses a shared group name (for example `UserDefaults(suiteName:)`). |
| APP-NOT-WRITING-GROUP | The app code never uses a shared group name. |
| NO-TIMELINE-RELOAD | No app code calls `reloadAllTimelines` or `reloadTimelines(ofKind:)`. |

## Why it matters

A widget is a separate process. It sees the app's data only through a shared App Group container. If the two targets declare different groups, the widget opens an empty container and shows its empty state. If the app does not reload the timelines after it writes, the widget keeps showing old data until the system refreshes it.

## Example

Bad:

```swift
// App
UserDefaults(suiteName: "group.example.app")?.set(3, forKey: "count")
// Widget
UserDefaults(suiteName: "group.example.widget")?.integer(forKey: "count")
```

Good:

```swift
// App, after writing
UserDefaults(suiteName: "group.example.shared")?.set(3, forKey: "count")
WidgetCenter.shared.reloadAllTimelines()
// Widget
UserDefaults(suiteName: "group.example.shared")?.integer(forKey: "count")
```

## How to fix

Add the App Groups capability to both targets with the same identifier. Use that identifier in the app and in the widget. Call `WidgetCenter.shared.reloadAllTimelines()` after every write.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "ios/widget-config", "path": "ios/App/StatusWidget/StatusWidget.swift", "reason": "The group name is built at runtime from a build setting" }
  ]
}
```

## Limits

- Entitlements are read as XML text. A binary plist is not read and counts as having no group.
- A group name that code builds at run time is not seen. Only `"group.…"` literals count.
- An entitlements file outside the widget folder counts as belonging to the app.
- Whether the App Group is registered with the developer account, whether the built product is signed with it and whether data arrives on a device need a build or a device. They are not checked.
