# review/external-payment-and-ratings

Severity: warning. Applies to any project with application source or a production bundle.

## What it catches

| Code | Check |
| --- | --- |
| EXTERNAL-PURCHASE | A link to a web checkout or payment page (`checkout`, `/buy`, `/pricing`, Stripe, PayPal, Gumroad, Paddle, Patreon and similar) or a web payment SDK, in source, i18n files or config. |
| REVIEW-GATING | A custom star/score comparison or rating prompt screen in a file that also calls the store review API. |

## Why it matters

App Store 3.1.1(a) and 3.1.3 require digital content and features to be sold through in-app purchase unless an entitlement allows a link out. App Store 5.6.1 and the Google Play In-App Review policy forbid asking the user about their opinion first and sending only happy users to the store prompt.

## Example

Bad:

```ts
if (rating >= 4) await InAppReview.requestReview();
```

Good:

```ts
// At a success moment, no pre-question, at most once per version:
await InAppReview.requestReview();
```

## How to fix

For links: remove them on iOS or sell through in-app purchase. For physical goods and real-world services, suppress the finding with a reason. For ratings: call only the system review API at a success moment and offer a separate feedback entry that does not depend on a rating.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "review/external-payment-and-ratings", "path": "src/pages/Shop.tsx", "reason": "Sells physical merchandise; guideline 3.1.3(e) applies and the review notes say so" }
  ]
}
```

## Limits

- A rating comparison used for something else (sorting, filtering) looks the same and needs a suppression with a reason.
- A link built at run time from several strings is not recognised.
