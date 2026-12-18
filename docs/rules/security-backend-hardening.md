# security/backend-hardening

Severity: error for rules and cost checks, warning for the rest. Applies when `firebase.json` exists at the project root.

## What it catches

| Code | Severity | Check |
| --- | --- | --- |
| B1 | error | Firestore rules exist and are not open: no `allow write: if true` and no test-mode expiry date (`request.time < timestamp.date(...)`). |
| B2 | error | The same for Storage rules, when `firebase.json` configures them. |
| B3 | error | Cloud Functions are capped: `setGlobalOptions({ maxInstances })` or `maxInstances` on every function. |
| B4 | warning | App Check is initialised in client code. |
| B5 | error | When rules mention a user-name field, they block reserved names (the app name, admin, support). |
| B6 | warning | There is some trace of rate limiting in the rules, functions or client. |
| B7 | warning | `@firebase/rules-unit-testing` is installed. |

Public reads (`allow read: if true`) are not failures; they are counted in the notes so you can confirm they are intended.

## Why it matters

A Firebase backend is reachable by anyone with the app. Open rules allow strangers to overwrite data. Uncapped functions turn a spike or a loop into a large bill. Without App Check, rate limits and reserved names the API can be scripted or used to impersonate official accounts.

## Example

Bad:

```
match /profiles/{id} { allow write: if true; }
```

Good:

```
match /profiles/{id} { allow write: if request.auth.uid == id; }
```

## How to fix

Follow the `fix` text on each finding.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "security/backend-hardening", "path": "firebase.json", "reason": "Rate limiting is enforced by the API gateway in front of the functions" }
  ]
}
```

## Limits

- B8 (billing budget alert) cannot be read from the project and is not checked; a note says so.
- Rules are matched textually. A rule that is open through a helper function is not recognised.
- B5 matches `matches(...)` patterns only up to the first closing parenthesis, so a pattern that contains `(?i)` before the app name is not recognised as protection.
- Findings for B3, B4, B6 and B7 point at `firebase.json`; use that path in a suppression.
