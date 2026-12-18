# review/permission-denied-path

Severity: warning. Applies to any project with application source or a production bundle.

## What it catches

| Code | Check |
| --- | --- |
| PERMISSION-WAIT-NATIVE | Native code stores a pending plugin call or continuation for a permission request, and the file has no timeout (`asyncAfter`, `Timer`, `withTimeout`, `postDelayed` and similar). |
| LOCATION-NO-FAILURE | `requestLocation()` or `startUpdatingLocation()` in a file without `didFailWithError`. |
| GEOLOCATION-NO-TIMEOUT | `navigator.geolocation.getCurrentPosition` or `watchPosition` in a file with no `timeout`. |

## Why it matters

Reviewers test with permissions denied and Location Services off (App Store 5.1.5, 5.1.1, 2.1). If the delegate or callback never fires, the pending call never resolves, the JS side waits forever and the screen hangs.

## Example

Bad:

```swift
pendingCall = call
manager.requestLocation()
```

Good:

```swift
pendingCall = call
manager.requestLocation()
DispatchQueue.main.asyncAfter(deadline: .now() + 10) { self.pendingCall?.resolve() }
// plus locationManager(_:didFailWithError:) that also resolves the call
```

## How to fix

Settle every pending call on every path: add a timeout that resolves with the current state, resolve at once when the service is off, implement `didFailWithError`, and let the app continue without the permission.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "review/permission-denied-path", "path": "ios/App/App/LocationPlugin.swift", "reason": "Every path resolves the call: the delegate failure path and a 10 second watchdog in start()" }
  ]
}
```

## Limits

- The check is per file. A timeout anywhere in the same file hides the finding even if it does not cover the pending call.
- Native permission flows are matched with Swift-style patterns (`pending…Call`, `saveCall`, continuations); Android flows are covered only by the JS geolocation check.
