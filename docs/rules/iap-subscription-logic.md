# iap/subscription-logic

Severity: warning (C4 is an error). Applies when `src/` contains purchase or subscription code.

## What it catches

| Code | Check |
| --- | --- |
| C1e | Lifetime and subscription products are both sold, but no code reads the renewal state (`willCancel`, `autoRenewStatus`, ...). |
| C2 | Restore uses `restored[0]` instead of choosing the highest plan. |
| C3 | An offer/discount page starts a purchase without checking the current entitlement. |
| C4 | The paywall advertises a free trial (`freeTrial`, `trialDays`, `introductoryPrice`) with no eligibility check anywhere (JS or Swift). |

## Why it matters

App Store 3.1.2 requires accurate subscription terms. A trial shown to a user who is not eligible is a misleading price claim. A lifetime purchase does not cancel an auto-renewing subscription, so the user keeps paying. A restore that picks the first entitlement shows the wrong plan, and an offer page shown to a paying subscriber invites a downgrade or a second purchase.

## Example

Bad:

```ts
label = `${product.trialDays} days free`;
```

Good:

```ts
const eligible = await NativePurchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifier: id });
label = eligible ? `${product.trialDays} days free` : null;
```

## How to fix

Follow the `fix` text on each finding: gate trial copy on `isEligibleForIntroOffer` or the equivalent check, sort restored purchases by plan level, return early from offer pages when the user already has access, and show a one-time notice when a lifetime buyer still has a renewing subscription.

## Suppressing

```json
{
  "suppress": [
    { "rule": "iap/subscription-logic", "path": "src/ui/Paywall.tsx", "reason": "Trial copy is only rendered after the native eligibility call returns true" }
  ]
}
```

## Limits

- Text matching only. Eligibility checks done in a different layer (for example a backend) are not seen, so C4 can be a false positive there.
- C3 only inspects files named like offer, discount, winback or retention pages.
- It does not compare code against App Store Connect or Play Console: group order, prices and trial lengths in the store are out of scope.
