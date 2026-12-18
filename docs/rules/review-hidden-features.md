# review/hidden-features

Severity: error for blocking checks, warning for checks that can be legitimate. Applies to any project with application source or a production bundle.

## What it catches

Code that hides or bypasses behaviour from App Review. Each finding starts with a check code.

| Code | Class | Check |
| --- | --- | --- |
| ENV-FORCE-UNLOCK | error | An environment variable that forces Premium, unlocks, bypasses or fakes a purchase. |
| REVIEW-DETECTION | error | Code that branches on being reviewed (`isAppStoreReview`, `reviewerMode`, `isInReview` and similar), in source or in the bundle. |
| JS-OBFUSCATION | error | An obfuscation tool in `package.json` or the bundler config. |
| BUNDLE-OBFUSCATED | error | A built bundle with more than 150 `_0x…` identifiers. |
| REMOTE-APP-URL | error | A literal `server.url` in the Capacitor config, so the app loads a remote site. |
| QUERY-MODE | error | Debug, demo, unlock or admin modes switched on by a URL parameter. |
| STAFF-GRANT | error | Staff or admin functions that grant Premium or items without a payment. |
| VARIANT-LEAK | error | Telegram Mini App or web-payment code inside the store bundle. |
| DEBUG-MENU | warning | A debug or developer menu component. |
| LOCAL-ENTITLEMENT | warning | Premium state read from local storage. |
| STAFF-ENTITLEMENT-WRITE | warning | Premium written in a file that has role checks but no purchase verification. |
| LIVE-UPDATE | warning | A remote code update dependency (Capgo, Appflow, expo-updates, CodePush and similar). |

Lines guarded by `import.meta.env.DEV`, `process.env.NODE_ENV`, `__DEV__`, `BuildConfig.DEBUG` (within 6 lines above) or a Swift/ObjC `#if DEBUG` region are ignored in source. They are not ignored in the production bundle (`dist/`, `www/`, `build/`, `out/`, `ios/App/App/public`), because a guard cannot protect code that already shipped.

## Why it matters

App Store 2.5.19 forbids hidden, dormant or undocumented features and treats obfuscation as grounds for removal. 2.5.2 forbids code that changes the app after review. 3.1.1 requires purchases to go through the store. A reviewer who sees a different app than users do, or an app with a second unlock path, rejects it.

## Example

Bad:

```ts
if (params.get('unlock') === '1') setPremium(true);
```

Good:

```ts
if (import.meta.env.DEV && params.get('unlock') === '1') setPremium(true);
```

## How to fix

Follow the `fix` on each finding. In short: guard development-only code with the build-time dev flag or delete it, remove obfuscators and `server.url`, delete staff grant paths, and keep other platform builds in separate sources.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "review/hidden-features", "path": "src/settings/DebugMenu.tsx", "reason": "The menu is a documented Developer options screen listed in the review notes" }
  ]
}
```

## Limits

- Detection is textual. A mode flag assembled from several strings is not recognised.
- A production bundle larger than 2 MB per file is not read. If no bundle exists the rule says so in its notes and cannot verify that dev-only code stays out of the build.
- Dot-directories (for example `.claude/`) are never scanned.
