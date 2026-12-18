# release/whats-new

Severity: warning. Applies to projects with a `src/` web layer. Skipped for a first release (1.0) that has no What's new screen yet.

## What it catches

| Code | Check |
| --- | --- |
| NO-WHATS-NEW | No `WHATS_NEW_VERSION` constant in `src/` after the first release. |
| VERSION-MISMATCH | The constant differs from the iOS `MARKETING_VERSION` or the Android `versionName` (`1.2` equals `1.2.0`). |
| MISSING-SECTION | No `whatsNew` section in the locale files, or it lacks `title`, a thank-you line (`promise`, `thanks` or `note`), one OK button (`cta`, `ok`, `done` or `continue`), at least one entry in `items`, or, when the app sells in-app purchases, a `pro*` upgrade card. |
| MISSING-TRANSLATION | A language file lacks a `whatsNew` key, or the value is empty. |
| ITEM-WITHOUT-TEXT | An item `id` in the data file has no `items.<id>` text. |
| NO-FIRST-INSTALL-GUARD | No code pairs a "seen" marker (`markSeen`, `lastSeenVersion`, ...) with a returning-user marker (onboarding flag, saved data, first-launch version), so new installs may see the update screen. |
| SHOWMODAL-NO-FALLBACK | `<dialog>.showModal()` is used without a `'showModal' in dialog` check; the method is missing on iOS 15.0 to 15.3. |
| UNDEFINED-CSS-VAR | The screen uses a CSS variable that no stylesheet or script defines. |

Files named `<lang>.android.json`, `<lang>.ios.json` and `<lang>.web.json` are platform overlays merged over the full locale at runtime. They are not languages and are not counted.

## Why it matters

People who update should learn once what changed, and people who install fresh should not see an update screen. A constant that lags the shipped version means the screen never shows or shows stale text. Missing translations show empty or fallback text. The store release note is a separate field and is not checked.

## Example

Bad:

```ts
export const WHATS_NEW_VERSION = '1.1'; // the app ships 1.2
```

Good:

```ts
export const WHATS_NEW_VERSION = '1.2';
```

## How to fix

Set the constant to the shipped version, list this release's items, give every locale file a full `whatsNew` object, and record the seen version so a first launch is marked seen without showing the screen.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "release/whats-new", "path": "src/whatsNew.ts", "reason": "This app shows release notes from a server-driven screen, not from a constant" }
  ]
}
```

## Limits

- The key names (`promise`, `cta`, `items`, `pro*`) and the constant name `WHATS_NEW_VERSION` are conventions. A screen built differently is reported as missing; suppress with a reason.
- Whether this release's text is new compared with the last release is not checked, because that needs release history.
- Native-only projects (no `src/`) are skipped.
- Locale files are found by directory name (`i18n`, `locales`, `lang`, `translations`) under `src/` and `public/locales`.
