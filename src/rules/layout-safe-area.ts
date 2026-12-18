import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, SourceFile } from '../types.js';

/**
 * Web content in a native shell must respect the status bar, the home indicator and the
 * system navigation bar. These are the static source checks: the viewport meta tag, the
 * Capacitor inset setting, whether the safe-area utilities the code uses are defined, the
 * Android fallback for env(), fixed bars that ignore the inset, page tops that ignore the
 * status bar, and the status bar style. Nothing is rendered or measured.
 */

const SRC_EXT = /\.(tsx|jsx|ts|js|vue|svelte|html)$/;
// Folders that do not ship in the app (docs, scripts, design drafts) are not scanned.
const SKIP = ['dist', 'ios', 'android', 'public', 'docs', 'scripts', 'design', 'mockups', 'mockup-source', 'marketing', 'backups', 'tmp'];
const SAFE_CLASS = /(?<![\w-])((?:-?[pm][tblrxyse]?|top|bottom|inset-x|inset-y|min-h|h)-safe(?:-[a-z]+)?)(?![\w-])/g;
const ENV = /env\(\s*safe-area-inset-(top|bottom|left|right)\s*(?:,\s*([^()]*?))?\s*\)/g;
const SAFE_HINT = /safe|--safe|safe-area-inset/;
const MAX_ENV_FINDINGS = 20;

const isTest = (p: string) => /\.(test|spec)\.[jt]sx?$|__tests__|\/test\//.test(`/${p}`);
const hidden = (p: string) => p.split('/').some((s) => s.startsWith('.'));

function gradleNum(ctx: ProjectContext, key: string): number | null {
  const t = ctx.read('android/variables.gradle') + ctx.read('android/app/build.gradle');
  const m = t.match(new RegExp(`${key}\\s*=?\\s*(\\d+)`));
  return m ? +m[1]! : null;
}

function capMajor(ctx: ProjectContext): number | null {
  const v = ctx.readJson<{ version?: string }>('node_modules/@capacitor/core/package.json')?.version;
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
}

const webSources = (ctx: ProjectContext) => ctx.files(['src'], /\.(tsx|jsx|ts|js|vue|svelte|html|css|scss)$/, { skip: SKIP });

export const layoutSafeArea: Rule = {
  id: 'layout/safe-area',
  title: 'Web content respects the status bar, home indicator and system bars',
  category: 'layout',
  severity: 'error',
  references: ['Apple HIG: Layout (safe areas)', 'Android 15 edge-to-edge enforcement'],
  rationale:
    'An app that draws edge to edge must pad its content with the safe-area insets. Without viewport-fit=cover every env(safe-area-inset-*) is 0. ' +
    'An undefined utility class or CSS variable fails silently to 0, so a bottom bar sits under the home indicator or the Android system keys and a header sits under the clock.',

  applies(ctx) {
    if (!ctx.platforms.has('ios') && !ctx.platforms.has('android')) return 'no iOS or Android project';
    if (!ctx.exists('index.html') && !ctx.exists('www') && !webSources(ctx).length) return 'no web layer (native-only project)';
    return true;
  },

  check(ctx) {
    const findings: Finding[] = [];
    const notes: string[] = [];
    const add = (severity: 'error' | 'warning', f: Omit<Finding, 'ruleId' | 'severity'>) => findings.push({ ruleId: this.id, severity, ...f });
    const fail = (f: Omit<Finding, 'ruleId' | 'severity'>) => add('error', f);
    const warn = (f: Omit<Finding, 'ruleId' | 'severity'>) => add('warning', f);

    const hasIos = ctx.exists('ios');
    const hasAndroid = ctx.exists('android');
    // When src/ holds real source, www/ is build output (skip it). Otherwise www/ is the app itself (small games) and is scanned.
    const srcCode = ctx.files(['src'], /\.(tsx|jsx|vue|svelte|ts|js)$/, { skip: SKIP }).filter((f) => !hidden(f.path)).length;
    const skip = srcCode >= 5 ? [...SKIP, 'www'] : SKIP;
    const all = ctx.files(['.'], /\.(tsx|jsx|ts|js|vue|svelte|html|css|scss)$/, { skip }).filter((f) => !hidden(f.path));
    const src = all.filter((f) => SRC_EXT.test(f.path) && !isTest(f.path) && !/\.d\.ts$/.test(f.path) && !/(capacitor|vite|tailwind|postcss|eslint)\.config\./.test(f.path));
    const cssFiles = all.filter((f) => /\.(css|scss)$/.test(f.path));
    const cssText = cssFiles.map((f) => f.text).join('\n');
    const allSrc = src.map((f) => f.text).join('\n');
    const twPath = ['tailwind.config.ts', 'tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs'].find((f) => ctx.exists(f));
    const twText = twPath ? ctx.read(twPath) : '';
    const plugin = ctx.deps['tailwindcss-safe-area'] || ctx.deps['tailwind-safe-area'];
    const capPath = ['capacitor.config.ts', 'capacitor.config.js', 'capacitor.config.json'].find((f) => ctx.exists(f));
    const capText = capPath ? ctx.read(capPath) : '';
    notes.push(`${src.length} source file(s), ${cssFiles.length} stylesheet(s) scanned`);

    // S1: viewport-fit=cover
    if (ctx.exists('index.html')) {
      const h = ctx.read('index.html');
      const meta = h.match(/<meta[^>]+name=["']viewport["'][^>]*>/i);
      if (!meta || !/viewport-fit\s*=\s*cover/i.test(meta[0])) {
        fail({
          file: 'index.html', line: meta ? lineOf(h, meta.index ?? 0) : undefined, evidence: meta ? lineAt(h, meta.index ?? 0) : undefined,
          message: 'NO-VIEWPORT-FIT the viewport meta tag lacks viewport-fit=cover, so env(safe-area-inset-*) is always 0',
          fix: 'Add ", viewport-fit=cover" to the content of <meta name="viewport">.',
        });
      }
    }

    // S2: iOS contentInset
    if (hasIos && capPath) {
      const m = capText.match(/contentInset['"]?\s*:\s*['"](\w+)['"]/);
      if (m && m[1] !== 'never') {
        fail({
          file: capPath, line: lineOf(capText, m.index ?? 0), evidence: lineAt(capText, m.index ?? 0),
          message: `CONTENT-INSET ios.contentInset is '${m[1]}': the web view starts below the status bar, which stays a native strip (a white band in a dark app)`,
          fix: "Pad page tops with calc(var(--safe-t) + 12px), set contentInset to 'never', then sync the iOS project.",
        });
      }
    }

    // S3: every *-safe class the code uses is defined; the --safe-t / --safe-b variables are defined
    const used = new Map<string, { file: string; line: number; evidence: string }>();
    for (const f of src) {
      SAFE_CLASS.lastIndex = 0;
      for (let m = SAFE_CLASS.exec(f.text); m; m = SAFE_CLASS.exec(f.text)) {
        if (!used.has(m[1]!)) used.set(m[1]!, { file: f.path, line: lineOf(f.text, m.index), evidence: lineAt(f.text, m.index) });
      }
    }
    const defined = (cls: string) =>
      new RegExp(`\\.${cls.replace(/[-]/g, '\\-')}(?![\\w-])`).test(cssText) ||
      twText.includes(`'${cls}'`) || twText.includes(`".${cls}"`) || twText.includes(`'.${cls}'`) || !!plugin;
    for (const v of ['--safe-t', '--safe-b']) {
      const usedVar = new RegExp(`var\\(\\s*${v}\\b`).test(`${cssText}\n${allSrc}`);
      if (usedVar && !new RegExp(`${v}\\s*:`).test(cssText)) {
        const side = v === '--safe-t' ? 'top' : 'bottom';
        fail({
          message: `UNDEFINED-SAFE-VAR var(${v}) is used but no stylesheet defines it; an invalid declaration silently becomes 0`,
          fix: `Define it in the main stylesheet: :root { ${v}: max(env(safe-area-inset-${side}, 0px), var(--safe-area-inset-${side}, 0px)); }`,
        });
      }
    }
    for (const [cls, at] of used) {
      if (defined(cls)) continue;
      fail({
        ...at,
        message: `UNDEFINED-SAFE-CLASS the class "${cls}" is used but defined nowhere, so it silently has no effect (a bottom bar slides under the system bar)`,
        fix: `Define .${cls} in the stylesheet (for example .pb-safe { padding-bottom: var(--safe-b); }) or install a safe-area Tailwind plugin.`,
      });
    }
    if (plugin) {
      warn({ message: `TAILWIND-PLUGIN-ENV-ONLY ${ctx.deps['tailwindcss-safe-area'] ? 'tailwindcss-safe-area' : 'tailwind-safe-area'} uses env() only, which is 0 in older Android WebViews`, fix: 'Prefer the --safe-t / --safe-b variables that fall back to var(--safe-area-inset-*).' });
    }

    // S4: Android 15+ fallback next to every env(safe-area-inset-*)
    const targetSdk = gradleNum(ctx, 'targetSdkVersion');
    const minSdk = gradleNum(ctx, 'minSdkVersion');
    if (hasAndroid && (targetSdk ?? 35) >= 35) {
      const covered = (t: string, i: number, side: string) =>
        /max\(\s*$/.test(t.slice(Math.max(0, i - 8), i)) && t.slice(i, i + 140).includes(`var(--safe-area-inset-${side}`);
      const hits: Array<{ f: SourceFile; index: number }> = [];
      for (const f of [...cssFiles, ...src]) {
        ENV.lastIndex = 0;
        for (let m = ENV.exec(f.text); m; m = ENV.exec(f.text)) if (!covered(f.text, m.index, m[1]!)) hits.push({ f, index: m.index });
      }
      for (const h of hits.slice(0, MAX_ENV_FINDINGS)) {
        fail({
          file: h.f.path, line: lineOf(h.f.text, h.index), evidence: lineAt(h.f.text, h.index),
          message: 'NO-ANDROID-FALLBACK env(safe-area-inset-*) has no var(--safe-area-inset-*) fallback; an older WebView on Android 15+ reports 0 and content sits under the system bars',
          fix: 'Write max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)).',
        });
      }
      if (hits.length > MAX_ENV_FINDINGS) notes.push(`NO-ANDROID-FALLBACK: ${hits.length} places in total, first ${MAX_ENV_FINDINGS} shown`);
    }
    const cap = capMajor(ctx);
    if (hasAndroid && cap !== null && cap < 8 && (targetSdk ?? 0) >= 35) {
      warn({ message: `CAPACITOR-NO-INSET-INJECTION Capacitor ${cap} does not inject the system-bar insets on Android 15`, fix: 'Check the top and bottom spacing on an Android 15 device, or move to Capacitor 8.' });
    }

    // S5/S6: fixed bars and panels account for the safe area
    let topRefs = 0;
    for (const f of src) {
      const t = f.text;
      const lines = t.split('\n');
      topRefs += (t.match(/safe-area-inset-top|--safe-t\b|pt-safe|mt-safe|top-safe|pt-page/g) || []).length;
      const strRe = /(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
      for (let m = strRe.exec(t); m; m = strRe.exec(t)) {
        const s = m[2]!;
        const tok = s.split(/\s+/);
        if (!tok.includes('bottom-0') && !tok.includes('top-0') && !tok.includes('inset-y-0') && !tok.some((x) => /^bottom-\d+$/.test(x))) continue;
        const line = lineOf(t, m.index);
        const near = lines.slice(Math.max(0, line - 2), line + 3).join('\n');
        if (/safe-area-ok/.test(near)) continue;
        // A cva variant string (shadcn sheet): position sits in the base class, only inset-x-0 + top/bottom-0 remain here.
        const otherPos = tok.some((x) => /(^|:)(absolute|relative|sticky|static)$/.test(x));
        const positioned = tok.includes('fixed') || (!otherPos && (tok.includes('inset-x-0') || tok.includes('inset-y-0')));
        // Desktop-only element (hidden ... md:flex) is not on a phone, so it cannot clash with the status bar.
        const desktopOnly = tok.includes('hidden') && tok.some((x) => /^(sm|md|lg|xl|2xl):(flex|block|grid|inline|inline-flex|table)$/.test(x));
        if (!positioned || desktopOnly || tok.includes('inset-0') || tok.includes('pointer-events-none')) continue;
        // A neighbouring line counts only for the same element's style={{...}} attribute.
        const ok = SAFE_HINT.test(s) || (/style=\{\{/.test(near) && /safe-area-inset|--safe/.test(near));
        const at = { file: f.path, line, evidence: lineAt(t, m.index) };
        if (tok.includes('inset-y-0') && !(/--safe-t|pt-safe|safe-area-inset-top/.test(s) && /--safe-b|pb-safe|safe-area-inset-bottom/.test(s))) {
          fail({ ...at, message: 'SIDE-PANEL-NO-INSET a side panel (inset-y-0) ignores the top and bottom safe area: its header sits under the status bar and its end under the system bar', fix: 'Add pt-[calc(var(--safe-t)+1rem)] and pb-[calc(var(--safe-b)+1rem)] to the panel.' });
        } else if (tok.includes('bottom-0') && !ok) {
          fail({ ...at, message: 'FIXED-BOTTOM-NO-INSET an element fixed to the bottom ignores the safe area, so the home indicator or the system keys overlap it', fix: 'Add pb-safe, or pb-[calc(0.5rem+var(--safe-b))].' });
        } else if (tok.includes('top-0') && !tok.includes('bottom-0') && !ok) {
          fail({ ...at, message: 'FIXED-TOP-NO-INSET an element fixed to the top ignores the safe area, so it sits under the status bar', fix: 'Add pt-safe, or pt-[calc(var(--safe-t)+0.5rem)].' });
        } else if (tok.some((x) => /^bottom-\d+$/.test(x) && x !== 'bottom-0') && tok.includes('fixed') && !ok && !/\.fixed\.bottom-\d+|\.fixed\[class\*=["']?bottom-/.test(cssText)) {
          warn({ ...at, message: `FLOATING-BOTTOM a floating element (${tok.find((x) => /^bottom-\d+$/.test(x))}) can overlap the bottom bar once the bar grows by the safe area`, fix: 'Use bottom: calc(<offset> + var(--safe-b)).' });
        }
      }
      // Full-screen opaque panel in a file with no trace of the safe area.
      const panel = t.match(/["'`][^"'`]*\bfixed inset-0\b[^"'`]*\bbg-(?:background|white|card|black(?!\/))\b[^"'`]*["'`]/);
      if (panel && !/items-center|justify-center|place-items-center|pointer-events-none/.test(panel[0]) && !/safe/.test(t)) {
        warn({ file: f.path, line: lineOf(t, panel.index ?? 0), evidence: lineAt(t, panel.index ?? 0), message: 'FULLSCREEN-PANEL a full-screen panel exists but the file never mentions the safe area, so its header or close button can sit under the status bar', fix: 'Pad the panel top with var(--safe-t).' });
      }
    }

    // S7: page tops use the top inset. CSS counts too: only usage (padding/margin/top/inset), not a definition.
    // Aliases are followed: --sat: var(--safe-t) then padding: calc(var(--sat) + 8px) counts as a page top.
    for (const f of cssFiles) {
      const t = f.text;
      const names = new Set(['--safe-t', '--safe-area-inset-top']);
      for (const m of t.matchAll(/(--[\w-]+)\s*:\s*[^;{}]*(?:var\(--safe-t\)|safe-area-inset-top)/g)) names.add(m[1]!);
      for (const m of t.matchAll(/(?:^|[;{\s])(?:padding(?:-top)?|margin(?:-top)?|top|inset(?:-block-start)?)\s*:\s*([^;}]*)/g)) {
        if ([...names].some((n) => m[1]!.includes(`var(${n})`)) || /env\(\s*safe-area-inset-top/.test(m[1]!)) topRefs++;
      }
    }
    if (hasIos && !topRefs) {
      fail({ message: 'NO-TOP-INSET no page uses the top safe area (safe-area-inset-top, --safe-t, pt-safe), so content runs under the status bar', fix: 'Pad page tops with pt-[calc(var(--safe-t)+12px)].' });
    }
    if (/(^|[\s"'`])pt-(1[2-9]|2\d)([\s"'`]|$)/m.test(allSrc) && topRefs < 3) {
      warn({ message: 'FIXED-PAGE-TOP-PADDING pages use a large fixed top padding (pt-12 to pt-29) instead of the safe area; it leaves an empty band on devices without a notch', fix: 'Replace it with pt-[calc(var(--safe-t)+12px)].' });
    }

    // S9: status bar style follows the app theme
    const darkMode = /\.dark\b|prefers-color-scheme:\s*dark/.test(cssText) || /darkMode/.test(twText);
    const styled = /(SystemBars|StatusBar)\??\.setStyle/.test(allSrc) || /(SystemBars|StatusBar)\s*:\s*\{[^}]*style/.test(capText);
    if ((hasIos || hasAndroid) && darkMode && !styled) {
      fail({ message: 'STATUS-BAR-STYLE the app has a dark theme but never sets the status bar style, so a dark app on a light device shows black clock icons on a dark background', fix: 'Call SystemBars.setStyle (Capacitor 8) or StatusBar.setStyle when the theme changes.' });
    }

    // S10: Android 14 and older keep the bars outside the page, in the theme colour
    if (hasAndroid && (minSdk ?? 0) < 35) {
      const native = ctx.files(['android/app/src/main'], /\.(java|kt|xml)$/, { skip: SKIP }).map((f) => f.text).join('\n');
      if (!/setStatusBarColor|statusBarColor/.test(native)) {
        warn({ message: `ANDROID-BAR-COLOR minSdk is ${minSdk ?? 'unset'}: on Android 14 and older the system bars sit outside the page in the theme default colour (a grey or black band)`, fix: 'Paint the bars with the page background (Window.setStatusBarColor / setNavigationBarColor, Android below 35).' });
      }
    }
    return { findings, notes };
  },
};
