# iap/refund-revocation

Severity: error. Applies to projects that use an in-app purchase library or StoreKit.

## What it catches

A refunded or revoked purchase that still unlocks paid features. Checks:

| Code | Check |
| --- | --- |
| R1 | Every `CAPPlugin, CAPBridgedPlugin` class in `ios/App/App` is registered (`packageClassList` or `registerPluginInstance`). |
| R2 | Swift code listens to `Transaction.updates` and reads `revocationDate` (skipped for RevenueCat, whose SDK handles refunds). |
| R3 | The plugin that holds that listener is registered, so the listener actually starts. |
| J0 | Some code under `src/` reads purchases from the store (`getPurchases`, `getCustomerInfo`, `restorePurchases`). |
| J1 | Every `getPurchases(...)` passes `onlyCurrentEntitlements: true` (`@capgo/native-purchases`). |
| J2 | Ownership logic excludes refunds: `!p.revocationDate` and, for Android, `purchaseState === '1'`. |
| J3 | The entitlement is re-read inside the foreground/resume handler. |
| J4a-c | Tests exist for: refunded purchase does not unlock Pro; Pro survives an unreachable store; the offline test also covers subscriptions (`expirationDate`). |
| J5 | Those tests pass. Runs only with `--run-tests`; otherwise a note says they were not executed. |

## Why it matters

App Store 3.1.1 and the Google Play Payments policy expect purchased access to follow the store's record. On iOS, `Transaction.all` lists refunded transactions too. Without a revocation listener, a revocation filter and a re-check on resume, a refunded user keeps paid features until the app is reinstalled.

## Example

Bad:

```ts
const { purchases } = await NativePurchases.getPurchases({ productType: 'inapp' });
return purchases.length > 0;
```

Good:

```ts
const { purchases } = await NativePurchases.getPurchases({ productType: 'inapp', onlyCurrentEntitlements: true });
return purchases.some((p) => !p.revocationDate && p.purchaseState === '1');
```

## How to fix

Follow the `fix` text on each finding. Short version: pass `onlyCurrentEntitlements: true`, filter on `revocationDate` and `purchaseState`, listen to `Transaction.updates` in a registered plugin, call the entitlement loader from the `appStateChange` handler (throttled, keeping the cached value when the store is unreachable), and add the three tests.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "iap/refund-revocation", "path": "src/legacy/*.ts", "reason": "Entitlements are validated server-side by the receipt service" }
  ]
}
```

## Limits

- The J1, J2 and J4 checks are written for `@capgo/native-purchases`. Other libraries (except RevenueCat) get a note to check refunds by hand.
- Detection is textual. A resume handler that calls the loader through a helper more than a few hundred characters away is not recognised.
- Tests are only executed with `--run-tests`, and only through `vitest`.
- It cannot see server-side validation or store configuration.
- Findings without a file (R2, J0, J2, J3, J4) can only be suppressed by omitting `path`.
