import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, Severity } from '../types.js';
import { LANG_MARKERS, NON_LATIN, USAGE_TO_API } from './_shared/permission-strings-data.js';
import { isBinaryPlist, parseStringsKeys, parseXcStrings, plistString, plistStringArray, plistUsageKeys } from './_shared/plist-text.js';

/**
 * Permission purpose strings (NS*UsageDescription) must be present, non-empty,
 * written in the app's development language and translated for every language
 * the app declares. A missing translation falls back to the development text,
 * so a device in another language shows a permission dialog in the wrong language.
 */

const SHORT_LIMIT = 15;
const SOURCE_FILE = /\.(m?[jt]sx?|cjs|vue|svelte|html?|json|swift|kt|java|m|mm)$/i;
const MAX_SOURCE_FILES = 2000;

interface Plist { path: string; dir: string; text: string; keys: ReturnType<typeof plistUsageKeys> }

/** The Info.plist that declares usage descriptions. ios/App/App is preferred (Capacitor), else the shortest path. */
function findPlist(ctx: ProjectContext): Plist | undefined {
  const found = ctx.files(['ios'], /^Info\.plist$/)
    .map((f) => ({ path: f.path, dir: f.path.replace(/\/[^/]+$/, ''), text: f.text, keys: plistUsageKeys(f.text) }))
    .filter((p) => p.keys.length > 0 && !isBinaryPlist(p.text));
  return found.find((p) => p.path === 'ios/App/App/Info.plist') ?? found.sort((a, b) => a.path.length - b.path.length)[0];
}

function developmentRegion(ctx: ProjectContext, plist: Plist): string {
  let value = plistString(plist.text, 'CFBundleDevelopmentRegion')?.value || 'en';
  // Xcode templates write $(DEVELOPMENT_LANGUAGE); resolve it from the project file, default "en".
  if (/^\$\(/.test(value)) {
    const pbx = ctx.files(['ios'], /^project\.pbxproj$/)[0]?.text ?? '';
    value = pbx.match(/DEVELOPMENT_LANGUAGE = "?([\w-]+)"?;/)?.[1] ?? 'en';
  }
  return value.split(/[-_]/)[0]!;
}

function detectLanguage(text: string, devRegion: string): string | undefined {
  for (const [lang, m] of Object.entries(LANG_MARKERS)) {
    if (lang === devRegion) continue;
    // Latin-script languages share words, so a single word hit is not proof: require a
    // diacritic or two distinct word hits. Non-Latin scripts are conclusive on their own.
    const wordHits = (text.match(new RegExp(m.words.source, m.words.flags.includes('i') ? 'gi' : 'g')) ?? []).length;
    if (m.chars.test(text) || (NON_LATIN.test(text) && m.words.test(text)) || wordHits >= 2) return lang;
  }
  return undefined;
}

function codeBlob(ctx: ProjectContext, plist: Plist): string {
  const web = ctx.files(['src', 'www', 'app'], SOURCE_FILE).slice(0, MAX_SOURCE_FILES);
  const native = ctx.files([plist.dir], /\.(swift|m)$/);
  return [...web, ...native].map((f) => f.text).join('\n');
}

export const i18nPermissionStrings: Rule = {
  id: 'i18n/permission-strings',
  title: 'Permission purpose strings are present and localized for every shipped language',
  category: 'i18n',
  severity: 'error',
  references: ['App Store 4.0 (Design)', 'App Store 5.1.1 (Data Collection and Storage)'],
  rationale:
    'Permission requests must be written in the same language as the app. If Info.plist text is in another language than the development language, ' +
    'or a declared language has no translation of a key, the system falls back to the development text and a reviewer sees the wrong language in the permission dialog. ' +
    'Empty strings are rejected, and a permission that no code uses is a separate rejection reason.',

  applies(ctx) {
    const all = ctx.files(['ios'], /^Info\.plist$/);
    if (!all.length) return 'no iOS Info.plist';
    if (all.every((f) => isBinaryPlist(f.text))) return 'Info.plist is a binary plist and cannot be read as text';
    return findPlist(ctx) ? true : 'no NS*UsageDescription keys declared';
  },

  check(ctx) {
    const plist = findPlist(ctx)!;
    const findings: Finding[] = [];
    const add = (severity: Severity, f: Omit<Finding, 'ruleId' | 'severity'>) => findings.push({ ruleId: this.id, severity, ...f });
    const dev = developmentRegion(ctx, plist);
    const keys = plist.keys.map((k) => k.key);

    // 1. Source text: not empty, not too short, written in the development language.
    for (const k of plist.keys) {
      const where = { file: plist.path, line: k.line };
      if (!k.value.trim()) {
        add('error', { ...where, message: `EMPTY-PURPOSE ${k.key} is empty and App Review rejects an empty purpose string`, fix: 'Write one sentence that says what the app does with this permission.' });
        continue;
      }
      if (k.value.length < SHORT_LIMIT) {
        add('warning', { ...where, evidence: k.value, message: `SHORT-PURPOSE ${k.key} is only ${k.value.length} characters and App Review expects a concrete reason`, fix: 'Say what the app does with the data and why.' });
      }
      const lang = detectLanguage(k.value, dev);
      if (lang) {
        add('error', {
          ...where,
          evidence: k.value.slice(0, 70),
          message: `WRONG-LANGUAGE ${k.key} looks like '${lang}' text but CFBundleDevelopmentRegion is '${dev}'`,
          fix: `Write the Info.plist text in '${dev}' and put the '${lang}' version in ${lang}.lproj/InfoPlist.strings.`,
        });
      }
    }

    // 2 and 3. Every declared language has a strings file (or xcstrings entry) with every key.
    const declared = plistStringArray(plist.text, 'CFBundleLocalizations');
    if (!declared.length) {
      add('warning', { file: plist.path, message: 'NO-LOCALIZATIONS CFBundleLocalizations is not set, so the App Store language list is incomplete', fix: 'Add a CFBundleLocalizations array that lists every shipped language, for example <string>en</string>.' });
    }
    const xc = ctx.files(['ios'], /^InfoPlist\.xcstrings$/);
    const xcFile = xc.find((f) => f.path.startsWith(`${plist.dir}/`)) ?? xc[0];
    const catalog = xcFile ? parseXcStrings(xcFile.text) : null;
    for (const lang of declared) {
      const stringsPath = `${plist.dir}/${lang}.lproj/InfoPlist.strings`;
      const isDev = lang.split(/[-_]/)[0] === dev;
      let have: Set<string> | null;
      if (ctx.exists(stringsPath)) {
        have = parseStringsKeys(ctx.read(stringsPath));
        if (!have) {
          add('error', { file: stringsPath, message: `BAD-STRINGS-FILE ${lang}.lproj/InfoPlist.strings has a syntax error and cannot be parsed`, fix: 'Use one `"Key" = "value";` entry per line, each ending in a semicolon.' });
          continue;
        }
      } else if (catalog?.strings && Object.values(catalog.strings).some((e) => e.localizations?.[lang])) {
        have = new Set(Object.entries(catalog.strings).filter(([, e]) => (e.localizations?.[lang]?.stringUnit?.value ?? '').trim() !== '').map(([k]) => k));
      } else if (isDev) {
        continue; // the development language is served by Info.plist itself
      } else {
        add('error', { file: plist.path, line: lineOf(plist.text, Math.max(0, plist.text.indexOf('<key>CFBundleLocalizations</key>'))), message: `MISSING-STRINGS-FILE ${lang}.lproj/InfoPlist.strings is missing, so '${lang}' devices see the '${dev}' text`, fix: `Create ${stringsPath} with a translation for every permission key, or add '${lang}' to InfoPlist.xcstrings.` });
        continue;
      }
      const missing = keys.filter((k) => !have!.has(k));
      if (missing.length) {
        add('error', { file: ctx.exists(stringsPath) ? stringsPath : xcFile?.path ?? plist.path, message: `MISSING-KEYS ${lang} has no translation for ${missing.join(', ')}, so these fall back to '${dev}'`, fix: `Add the missing keys to the '${lang}' strings.` });
      }
    }

    // 4. Declared permissions the code never uses.
    const blob = codeBlob(ctx, plist);
    if (blob) {
      for (const k of plist.keys) {
        const re = USAGE_TO_API[k.key];
        if (re && !re.test(blob)) {
          add('warning', { file: plist.path, line: k.line, message: `UNUSED-PERMISSION ${k.key} is declared but no code that uses it was found (App Store 5.1.1)`, fix: 'Remove the key if the app does not need the permission.' });
        }
      }
    }

    // 5. The web layer uses the same language as the development language.
    const html = ctx.read('index.html');
    for (const [re, label] of [[/<html[^>]*\blang=["']([^"']+)["']/i, 'index.html <html lang>'], [/property=["']og:locale["'][^>]*content=["']([^"']+)["']/i, 'index.html og:locale']] as const) {
      const m = html.match(re);
      if (m && m[1]!.split(/[-_]/)[0]!.toLowerCase() !== dev) {
        add('error', { file: 'index.html', line: lineOf(html, m.index ?? 0), evidence: lineAt(html, m.index ?? 0), message: `WEB-LANG-MISMATCH ${label} is "${m[1]}" but the development language is '${dev}'`, fix: `Set it to '${dev}' so the app does not mix languages.` });
      }
    }
    for (const mf of ['vite.config.ts', 'vite.config.js', 'public/manifest.webmanifest', 'public/manifest.json']) {
      const text = ctx.read(mf);
      const m = text.match(/\blang:\s*['"]([^'"]+)['"]|"lang"\s*:\s*"([^"]+)"/);
      if (!m) continue;
      const lang = (m[1] ?? m[2])!;
      if (lang.split(/[-_]/)[0]!.toLowerCase() !== dev) {
        add('error', { file: mf, line: lineOf(text, m.index ?? 0), evidence: lineAt(text, m.index ?? 0), message: `WEB-LANG-MISMATCH manifest lang "${lang}" is not the development language '${dev}'`, fix: `Set the manifest lang to '${dev}'.` });
      }
      break;
    }

    return { findings, notes: [`development language '${dev}'; ${keys.length} permission key(s); declared languages: ${declared.join(', ') || 'none'}`] };
  },
};
