import { lineAt, lineOf } from '../context.js';
import type { Finding, Rule } from '../types.js';

/**
 * Every image, icon, font, sound and video the app shows must ship inside the
 * app bundle. Data APIs are fine; remote *assets* are not.
 */

const TEXT = /\.(tsx?|jsx?|mjs|cjs|html?|css|scss|json|swift)$/i;
const SKIP = ['android', 'fastlane', 'screenshots', 'store-assets'];
const EXT = 'png|jpe?g|webp|gif|svg|ico|avif|heic|bmp|woff2?|ttf|otf|eot|mp3|mp4|wav|m4a|aac|ogg|webm|mov|lottie';

// Quantifiers are bounded (2048) so a pathological minified line cannot make a scan quadratic.
const PATTERNS: Array<[string, RegExp]> = [
  ['remote file (image/font/audio/video)', new RegExp(`https?://[^\\s"'\`)<>]{1,2048}\\.(${EXT})(\\?[^\\s"'\`)<>]{0,2048})?(?=["'\`)\\s<>]|$)`, 'gi')],
  ['image/font CDN', /https?:\/\/[a-z0-9.-]*(mzstatic\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com|picsum\.photos|gravatar\.com|placehold\.co|via\.placeholder\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)[^\s"'`)<>]{0,2048}/gi],
  ['<img> with a remote src', /<img\b[^>]*\bsrc\s*=\s*["']https?:/gi],
  ['CSS url() pointing at the network', /url\(\s*["']?https?:/gi],
  ['<link>/<script> loaded from the network', /<(link|script)\b[^>]*\b(href|src)\s*=\s*["']https?:/gi],
  ['AsyncImage (SwiftUI network image)', /AsyncImage\s*\(/g],
];

export const noRemoteAssets: Rule = {
  id: 'assets/no-remote-assets',
  title: 'Images, fonts and media ship inside the app',
  category: 'release',
  severity: 'error',
  references: ['App Store 2.1 (App Completeness)', 'App Store 4.2 (Minimum Functionality)'],
  rationale:
    'An asset loaded from a URL renders as a broken image offline, on a slow network, or when the host moves the file. ' +
    'Reviewers test on throttled networks; users open the app on planes. Bundle the file or inline it.',

  applies(ctx) {
    const roots = ['src', 'public', 'index.html', 'dist', 'ios/App/App/public'];
    if (roots.some((r) => ctx.exists(r))) return true;
    return ctx.files(['.'], /\.swift$/).length > 0 || 'no web sources and no Swift files';
  },

  check(ctx) {
    const webRoots = ['src', 'public', 'index.html', 'dist', 'ios/App/App/public'].filter((r) => ctx.exists(r));
    const testFile = /\.(test|spec)\.[jt]sx?$|\.map$/;
    const files = [
      ...ctx.files(webRoots, TEXT, { skip: SKIP }),
      // Native projects without a web layer: scan Swift sources too.
      ...(ctx.exists('src') ? [] : ctx.files(['.'], /\.swift$/, { skip: SKIP })),
    ].filter((f, i, all) => !testFile.test(f.path) && all.findIndex((g) => g.path === f.path) === i);

    const findings: Finding[] = [];
    for (const f of files) {
      for (const [name, re] of PATTERNS) {
        re.lastIndex = 0;
        const m = re.exec(f.text);
        if (!m) continue;
        findings.push({
          ruleId: this.id,
          severity: this.severity,
          file: f.path,
          line: lineOf(f.text, m.index),
          message: `${name}`,
          evidence: lineAt(f.text, m.index),
          fix: 'Download the file into the app (e.g. src/assets/) and import it, or inline it as a data URI.',
        });
      }
    }
    return { findings, notes: [`${files.length} file(s) scanned in ${webRoots.join(', ') || 'Swift sources'}`] };
  },
};
