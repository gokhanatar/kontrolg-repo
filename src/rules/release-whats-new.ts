import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, SourceFile } from '../types.js';

/**
 * An update should tell people what changed. The app shows one "What's new"
 * screen per release; this rule checks that the screen exists, is tied to the
 * shipped version, has text for every language, is not shown on a fresh install
 * and only uses CSS variables the app defines. The store release note
 * (appStoreVersionLocalizations.whatsNew) is a different thing and is not checked.
 */

const CODE = /\.(tsx?|jsx?|vue|svelte)$/;
const VERSION_RE = /\b(WHATS_?NEW_?VERSION|WHATS_?NEW_?RELEASE(?:_?ID)?|whatsNewVersion)\b\s*[:=]\s*['"`]([^'"`]+)['"`]/;
const LANG_DIR = /[\\/](i18n|locales?|lang|translations?)[\\/]/i;
// Platform overlay files (en.android.json, tr.ios.json, ...) hold a few platform texts and are merged over the
// full locale at runtime. They are not languages and are never counted as one.
const OVERLAY = /\.(android|ios|web)\.json$/i;
const norm = (v: unknown) => String(v ?? '').trim().replace(/(\.0)+$/, '');

/** The most common MARKETING_VERSION; on a tie, the value from the shallowest project file. */
function iosVersion(ctx: ProjectContext): string | null {
  const stats = new Map<string, { count: number; depth: number }>();
  for (const f of ctx.files(['ios'], /^project\.pbxproj$/)) {
    const depth = f.path.split('/').length;
    for (const m of f.text.matchAll(/MARKETING_VERSION = ([^;]+);/g)) {
      const v = m[1]!.replace(/"/g, '').trim();
      const s = stats.get(v);
      stats.set(v, { count: (s?.count ?? 0) + 1, depth: Math.min(s?.depth ?? depth, depth) });
    }
  }
  const best = [...stats.entries()].sort((a, b) => b[1].count - a[1].count || a[1].depth - b[1].depth)[0];
  return best ? best[0] : null;
}

function androidVersion(ctx: ProjectContext): string | null {
  for (const f of ['android/app/build.gradle', 'android/app/build.gradle.kts']) {
    const m = ctx.read(f).match(/versionName\s*=?\s*["']([^"']+)["']/);
    if (m) return m[1]!;
  }
  return null;
}

interface LangFile { p: string; lang: string; wn: unknown }

/** Locale files: src/i18n/*.json, src/locales/*.json, src/locales/<lang>/*.json, public/locales/<lang>/*.json. */
function langFiles(ctx: ProjectContext): LangFile[] {
  const files = ctx.files(['src', 'public/locales'], /\.json$/, { skip: ['dist'] })
    .filter((f) => LANG_DIR.test(f.path) && !OVERLAY.test(f.path.split('/').pop()!));
  const out: LangFile[] = [];
  for (const f of files) {
    let j: Record<string, unknown>;
    try { j = JSON.parse(f.text) as Record<string, unknown>; } catch { continue; }
    const base = f.path.split('/').pop()!;
    const key = Object.keys(j).find((k) => /^whats_?new$/i.test(k));
    out.push({
      p: f.path,
      lang: /^[a-z]{2}([-_][A-Za-z]+)?\.json$/.test(base) ? base.replace(/\.json$/, '') : f.path.split('/').slice(-2, -1)[0]!,
      wn: key ? j[key] : undefined,
    });
  }
  return out;
}

const flat = (o: unknown, pre = ''): Array<[string, unknown]> =>
  Object.entries((o ?? {}) as Record<string, unknown>).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v] as [string, unknown]]);

const codeFiles = (ctx: ProjectContext): SourceFile[] => ctx.files(['src'], CODE, { skip: ['dist'] });
const isFirstRelease = (ctx: ProjectContext) => {
  const target = iosVersion(ctx) ?? androidVersion(ctx);
  return !target || /^1(\.0){0,2}$/.test(target);
};

export const releaseWhatsNew: Rule = {
  id: 'release/whats-new',
  title: 'An in-app "What\'s new" screen tells updating users what changed',
  category: 'release',
  severity: 'warning',
  references: ['App Store 2.1 (App Completeness)'],
  rationale:
    'People who update should see what changed once, and people who install fresh should not. ' +
    'A screen whose version constant lags the shipped version, whose text is missing in a language, or that defaults to showing on first launch ' +
    'either never appears or confuses new users. The text must come from the locale files in every shipped language.',

  applies(ctx) {
    const files = codeFiles(ctx);
    if (!files.length) return 'no src/ web sources (native project): check the What\'s new screen by hand';
    if (!files.some((f) => VERSION_RE.test(f.text)) && isFirstRelease(ctx)) return 'first release (1.0): the What\'s new screen is needed from 1.1';
    return true;
  },

  check(ctx) {
    const findings: Finding[] = [];
    const add = (f: Omit<Finding, 'ruleId' | 'severity'>) => findings.push({ ruleId: this.id, severity: this.severity, ...f });
    const files = codeFiles(ctx);
    const verFile = files.find((f) => VERSION_RE.test(f.text));
    if (!verFile) {
      add({ message: 'NO-WHATS-NEW no What\'s new screen: no WHATS_NEW_VERSION constant found in src/', fix: 'Add a screen that reads a WHATS_NEW_VERSION constant and shows once per release to users who update.' });
      return { findings };
    }
    const vt = verFile.text;
    const vm = VERSION_RE.exec(vt)!;
    const wnVersion = vm[2]!;
    const vline = lineOf(vt, vm.index);
    const notes = [`version constant ${wnVersion} in ${verFile.path}`];

    // Version constant matches the shipped version (iOS MARKETING_VERSION, Android versionName).
    for (const [name, v] of [['iOS MARKETING_VERSION', iosVersion(ctx)], ['Android versionName', androidVersion(ctx)]] as const) {
      if (v && norm(v) !== norm(wnVersion)) {
        add({ file: verFile.path, line: vline, evidence: lineAt(vt, vm.index), message: `VERSION-MISMATCH constant "${wnVersion}" is not ${name} "${v}"`, fix: 'Set the constant to the version you ship and update the items for this release.' });
      }
    }

    // Texts come from the locale files, in every language.
    const langs = langFiles(ctx);
    const withWn = langs.filter((l) => l.wn && typeof l.wn === 'object');
    if (!withWn.length) {
      add({ message: 'MISSING-SECTION no locale file has a "whatsNew" section; the text must come from the locale files', fix: 'Add a whatsNew object to every locale file and read it from the screen.' });
    }
    const base = withWn.find((l) => /^en/.test(l.lang)) ?? withWn.find((l) => /^tr/.test(l.lang)) ?? withWn[0];
    if (base) {
      const baseKeys = flat(base.wn).map(([k]) => k);
      const need: Array<[string, RegExp]> = [
        ['title', /^title$/],
        ['promise (a thank-you line for customers)', /^(promise|thanks|note)$/i],
        ['cta (one OK button)', /^(cta|ok|done|continue)$/i],
        ['items.* (at least one item)', /^items\./],
      ];
      if (ctx.hasDep(/native-purchases|purchases-capacitor|cordova-plugin-purchase|in-app-purchase|revenuecat/i)) {
        need.push(['pro* (a polite upgrade card: proTitle, proDesc)', /^pro(?=[A-Z_.])/]);
      }
      for (const [label, re] of need) {
        if (!baseKeys.some((k) => re.test(k))) add({ file: base.p, message: `MISSING-SECTION whatsNew.${label} is missing`, fix: `Add the key to whatsNew in ${base.p}.` });
      }
      for (const l of langs) {
        const have = new Map(flat(l.wn));
        const miss = baseKeys.filter((k) => !have.has(k) || String(have.get(k)).trim() === '');
        if (miss.length) {
          add({ file: l.p, message: `MISSING-TRANSLATION whatsNew is missing or empty for ${miss.length} key(s) (${miss.slice(0, 4).join(', ')}${miss.length > 4 ? ', ...' : ''})`, fix: 'Translate every whatsNew key; an empty string counts as missing.' });
        }
      }
      // Every item id in the data file has text.
      const ids = [...vt.matchAll(/\bid\s*:\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1]!);
      const missing = ids.filter((id) => !baseKeys.some((k) => k.startsWith(`items.${id}.`)));
      if (missing.length) {
        add({ file: verFile.path, message: `ITEM-WITHOUT-TEXT items have no text in ${base.p}: ${missing.join(', ')}`, fix: 'Add items.<id> with its text under whatsNew in every locale file.' });
      }
      const itemCount = new Set(baseKeys.filter((k) => k.startsWith('items.')).map((k) => k.split('.')[1])).size;
      notes.push(`${withWn.length}/${langs.length} language file(s) have whatsNew; ${itemCount} item(s)`);
    }

    // A fresh install must not see it: a "seen" marker plus a returning-user marker in the same code.
    const seenRe = /markSeen|seenRelease|setSeen|lastSeenVersion|whatsNewSeen/;
    const returningRe = /onboard|firstLaunch|isFirstRun|hasLaunched|launchCount|installedVersion|firstInstall|isReturning|returningUser|existingUser|hasSave|saveData|highScore|bestScore|hasProgress|levelProgress/i;
    if (!files.some((f) => seenRe.test(f.text) && returningRe.test(f.text))) {
      add({ file: verFile.path, message: 'NO-FIRST-INSTALL-GUARD new installs and updates are not told apart: no "seen" marker next to a returning-user marker', fix: 'Record the seen version, and on first launch (no onboarding flag, saved data or first-launch version) mark it seen without showing the screen.' });
    }

    // <dialog>.showModal() is missing on iOS 15.0 to 15.3.
    for (const f of files.filter((x) => /showModal\(/.test(x.text) && /whats_?new/i.test(x.text))) {
      if (!/['"]showModal['"]\s+in\b/.test(f.text)) {
        const at = f.text.search(/showModal\(/);
        add({ file: f.path, line: lineOf(f.text, at), evidence: lineAt(f.text, at), message: 'SHOWMODAL-NO-FALLBACK showModal() is used without a feature check; <dialog> is missing on iOS 15.0 to 15.3', fix: 'Test `\'showModal\' in dialog` and fall back to a fixed-position overlay.' });
      }
    }

    // CSS variables used by the screen are defined somewhere in the app.
    const styles = ctx.files(['src'], /\.(css|scss)$/, { skip: ['dist'] }).map((f) => f.text).join('\n') + ctx.read('index.html');
    const allSrc = styles + files.map((f) => f.text).join('\n');
    const defined = new Set([...allSrc.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!)
      .concat([...allSrc.matchAll(/setProperty\(\s*['"`](--[\w-]+)/g)].map((m) => m[1]!)));
    const wnCode = files.filter((f) => /whats_?new/i.test(f.path.split('/').pop()!) || /whats_?new/i.test(f.text.slice(0, 400))).map((f) => f.text).join('\n');
    const wnCss = [...styles.matchAll(/[^{}]*whats_?new[^{}]*\{[^}]*\}/gi)].map((m) => m[0]).join('\n');
    const used = new Set([...(wnCode + wnCss).matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]!));
    for (const m of vt.matchAll(/['"`](--[\w-]+)['"`]/g)) {
      used.add(m[1]!);
      if (/-soft\)/.test(wnCode)) used.add(`${m[1]}-soft`);
    }
    const undef = [...used].filter((v) => !defined.has(v));
    if (undef.length) {
      add({ file: verFile.path, message: `UNDEFINED-CSS-VAR the screen uses CSS variables the app does not define: ${undef.slice(0, 5).join(', ')}`, fix: 'Use the app\'s own colour variables; undefined ones usually mean a copied design or a typo.' });
    }
    return { findings, notes };
  },
};
