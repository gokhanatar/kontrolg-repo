# layout/safe-area

Severity: error (some sub-checks are warnings). Applies to projects with an `ios/` or `android/` folder and a web layer (`index.html`, `www/` or web sources in `src/`). Skipped otherwise.

## What it catches

| Code | Severity | Check |
| --- | --- | --- |
| NO-VIEWPORT-FIT | error | `index.html` has no `viewport-fit=cover` in the viewport meta tag, so `env(safe-area-inset-*)` is always 0. |
| CONTENT-INSET | error | The Capacitor config sets `ios.contentInset` to anything but `never` while an iOS project exists: the status bar stays a native strip. |
| UNDEFINED-SAFE-CLASS | error | A `*-safe` utility class (`pb-safe`, `pt-safe`, `top-safe`, ...) is used but defined in no stylesheet or Tailwind config. A safe-area Tailwind plugin counts as a definition. |
| UNDEFINED-SAFE-VAR | error | `var(--safe-t)` or `var(--safe-b)` is used but no stylesheet defines it. |
| NO-ANDROID-FALLBACK | error | `env(safe-area-inset-*)` has no `var(--safe-area-inset-*)` fallback inside `max(...)`. Checked when the Android target SDK is 35 or higher (or unknown). Up to 20 findings are listed; a note gives the total. |
| FIXED-BOTTOM-NO-INSET | error | An element fixed to the bottom does not use the safe area. |
| FIXED-TOP-NO-INSET | error | An element fixed to the top does not use the safe area. |
| SIDE-PANEL-NO-INSET | error | A side panel (`inset-y-0`) ignores the top or the bottom safe area. |
| NO-TOP-INSET | error | An iOS project where no source or stylesheet uses the top safe area at all. |
| STATUS-BAR-STYLE | error | The app has a dark theme but never sets the status bar style (`StatusBar.setStyle`, `SystemBars.setStyle` or the Capacitor plugin config). |
| FLOATING-BOTTOM | warning | A fixed `bottom-N` element may overlap a bottom bar that grows by the safe area. |
| FULLSCREEN-PANEL | warning | A full-screen opaque panel sits in a file that never mentions the safe area. |
| FIXED-PAGE-TOP-PADDING | warning | A large fixed top padding (`pt-12` to `pt-29`) is used and fewer than three places use the top safe area. |
| TAILWIND-PLUGIN-ENV-ONLY | warning | A safe-area Tailwind plugin is installed. It only uses `env()`. |
| CAPACITOR-NO-INSET-INJECTION | warning | Capacitor below 8 with Android target SDK 35 or higher. Needs `node_modules` to be present. |
| ANDROID-BAR-COLOR | warning | Android minSdk below 35 and no `setStatusBarColor` or `statusBarColor` in native code. |

A line near the element that contains the comment `safe-area-ok` marks a deliberate exception.

## Why it matters

Since Android 15 apps draw edge to edge, and iOS draws under the status bar and the home indicator when the web view fills the screen. Content that does not add the safe-area insets sits under the clock, the home indicator or the system keys. A utility class or CSS variable that nobody defines fails silently to 0, and an older Android WebView reports 0 for `env()` unless the Capacitor-injected variable is used as well.

## Example

Bad:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

```tsx
<nav className="fixed bottom-0 inset-x-0 bg-card">...</nav>
```

Good:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

```css
:root { --safe-b: max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px)); }
.pb-safe { padding-bottom: var(--safe-b); }
```

```tsx
<nav className="fixed bottom-0 inset-x-0 bg-card pb-safe">...</nav>
```

## How to fix

Add `viewport-fit=cover`. Define `--safe-t` and `--safe-b` with the `max(env(...), var(--safe-area-inset-...))` form and the utility classes that use them. Pad fixed bars and page tops with them. Set `contentInset` to `never` only after the page tops use the inset, then sync the iOS project. Call the status bar style API when the theme changes.

## Suppressing

In `.kontrolg.json`:

```json
{
  "suppress": [
    { "rule": "layout/safe-area", "path": "src/components/Toast.tsx", "reason": "A decorative strip with no content; it may overlap the system bar" }
  ]
}
```

## Limits

- The rule reads source text. It does not render the app, so it cannot see content that still overlaps a system bar at run time, or a gap above the first element.
- Class names are matched as plain strings in quotes. Classes built at run time are not seen.
- Folders that normally do not ship (`docs`, `scripts`, `design`, `mockups`, `marketing`, `backups`, `tmp`, `public`) are skipped.
- A native-only project (no web layer) is skipped.
