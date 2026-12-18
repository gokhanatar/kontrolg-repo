# assets/no-remote-assets

Severity: error. Applies to projects with a web layer (`src/`, `public/`, `index.html`, `dist/`, `ios/App/App/public`) or, for native-only projects, Swift sources. Test files and source maps are skipped.

## What it catches

| Check | Example |
| --- | --- |
| A URL that ends in an asset extension (image, font, audio, video, Lottie) | `"https://cdn.example.com/hero.webp"` |
| A known image/font CDN host | `fonts.googleapis.com`, `images.unsplash.com`, `unpkg.com` |
| `<img>` with a network `src` | `<img src="https://…">` |
| CSS `url()` pointing at the network | `background: url("https://…")` |
| `<link>` / `<script>` loaded from the network | `<link href="https://fonts…">` |
| SwiftUI `AsyncImage` | `AsyncImage(url: …)` |

Data APIs are not assets and are not reported: `fetch('https://api.example.com/rates')` is fine.

## Why it matters

A remote asset renders as an empty box offline, on a slow network, or when the host moves the file. App Review tests on throttled networks, and a broken first screen reads as an incomplete app (App Store 2.1, 4.2). Users open apps on planes and in tunnels. A bundled file costs a few kilobytes and never fails.

## Example

Bad:

```tsx
<img src="https://cdn.example.com/icons/pro.png" alt="" />
```

Good:

```tsx
import proIcon from './assets/pro.png';
<img src={proIcon} alt="" />
```

## How to fix

Download the file into the app (for example `src/assets/`) and import it, or inline small images as data URIs. Self-host web fonts with `@font-face` pointing at a bundled file.

## Suppressing

```json
{
  "suppress": [
    { "rule": "assets/no-remote-assets", "path": "src/marketing/*.html", "reason": "Marketing pages open in the system browser, not inside the app" }
  ]
}
```

## Limits

- One finding per pattern per file: the first occurrence is reported, so fixing it may reveal the next.
- URLs assembled at run time (`base + name + '.png'`) are not visible to a text scan.
- Files larger than 2 MB are not read.
