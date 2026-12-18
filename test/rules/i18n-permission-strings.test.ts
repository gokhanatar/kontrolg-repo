import { describe, expect, it } from 'vitest';
import { createContext } from '../../src/context.js';
import { i18nPermissionStrings } from '../../src/rules/i18n-permission-strings.js';
import { parseStringsKeys, parseXcStrings, plistStringArray, plistUsageKeys } from '../../src/rules/_shared/plist-text.js';
import { runRules } from '../../src/runner.js';
import { runFixture, tempProject } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(i18nPermissionStrings, `i18n-permission-strings/${dir}`);
const code = (m: string) => m.split(' ')[0];

function plist(opts: { region?: string; locs?: string[]; keys?: Array<[string, string]> }): string {
  const locs = opts.locs ? `<key>CFBundleLocalizations</key><array>${opts.locs.map((l) => `<string>${l}</string>`).join('')}</array>` : '';
  const keys = (opts.keys ?? []).map(([k, v]) => `<key>${k}</key><string>${v}</string>`).join('');
  return `<plist><dict><key>CFBundleDevelopmentRegion</key><string>${opts.region ?? 'en'}</string>${locs}${keys}</dict></plist>`;
}

async function runTemp(files: Record<string, string>) {
  const ctx = createContext(tempProject(files));
  return (await runRules(ctx, [i18nPermissionStrings], { config: { rules: {}, suppress: [] } })).results[0]!;
}

describe('i18n/permission-strings', () => {
  it('flags wrong-language, empty, short and unused strings, bad or missing translations and a mixed-language web layer', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const byCode = (c: string) => r.findings.filter((f) => code(f.message) === c);
    expect(byCode('WRONG-LANGUAGE')).toHaveLength(1);
    expect(byCode('WRONG-LANGUAGE')[0]!.message).toContain("looks like 'de' text but CFBundleDevelopmentRegion is 'en'");
    expect(byCode('EMPTY-PURPOSE')[0]!.message).toContain('NSMicrophoneUsageDescription');
    expect(byCode('SHORT-PURPOSE')[0]!.message).toContain('NSContactsUsageDescription');
    expect(byCode('MISSING-STRINGS-FILE')[0]!.message).toContain('fr.lproj/InfoPlist.strings');
    expect(byCode('BAD-STRINGS-FILE')[0]!.file).toBe('ios/App/App/es.lproj/InfoPlist.strings');
    const missing = byCode('MISSING-KEYS')[0]!;
    expect(missing.file).toBe('ios/App/App/de.lproj/InfoPlist.strings');
    expect(missing.message).toContain('NSMicrophoneUsageDescription, NSContactsUsageDescription');
    expect(byCode('UNUSED-PERMISSION').map((f) => f.message.split(' ')[1]).sort()).toEqual(['NSContactsUsageDescription', 'NSMicrophoneUsageDescription']);
    expect(byCode('WEB-LANG-MISMATCH').map((f) => f.file).sort()).toEqual(['index.html', 'public/manifest.webmanifest']);
    expect(byCode('WEB-LANG-MISMATCH').every((f) => f.line && f.line > 0)).toBe(true);
    // The development language needs no strings file: Info.plist already holds its text.
    expect(r.findings.some((f) => f.message.includes('en.lproj'))).toBe(false);
    expect(byCode('UNUSED-PERMISSION').every((f) => f.severity === 'warning')).toBe(true);
    expect(byCode('MISSING-KEYS')[0]!.severity).toBe('error');
  });

  it('passes complete localization through .strings files and an xcstrings catalog', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('warns when CFBundleLocalizations is not declared', async () => {
    const r = await runTemp({ 'ios/App/App/Info.plist': plist({ keys: [['NSCameraUsageDescription', 'Used to scan a barcode on a package.']] }) });
    expect(r.findings.map((f) => code(f.message))).toEqual(['NO-LOCALIZATIONS']);
    expect(r.findings[0]!.severity).toBe('warning');
  });

  it('reports a key missing from an xcstrings language', async () => {
    const r = await runTemp({
      'ios/App/App/Info.plist': plist({ locs: ['en', 'fr'], keys: [['NSCameraUsageDescription', 'Used to scan a barcode on a package.'], ['NSMicrophoneUsageDescription', 'Used to record a voice note for an entry.']] }),
      'ios/App/App/InfoPlist.xcstrings': JSON.stringify({ sourceLanguage: 'en', strings: { NSCameraUsageDescription: { localizations: { fr: { stringUnit: { state: 'translated', value: 'Scanner.' } } } } } }),
      'src/a.ts': 'getUserMedia({ audio: true, video: true })',
    });
    expect(r.findings.map((f) => code(f.message))).toEqual(['MISSING-KEYS']);
    expect(r.findings[0]!.file).toBe('ios/App/App/InfoPlist.xcstrings');
  });

  it('resolves $(DEVELOPMENT_LANGUAGE) from the project file', async () => {
    const files = {
      'ios/App/App/Info.plist': plist({ region: '$(DEVELOPMENT_LANGUAGE)', keys: [['NSCameraUsageDescription', 'Die Kamera wird verwendet, damit Ihre Bilder gespeichert werden.']] }),
      'src/a.ts': 'getUserMedia({ video: true })',
    };
    const de = await runTemp({ ...files, 'ios/App.xcodeproj/project.pbxproj': 'DEVELOPMENT_LANGUAGE = de;' });
    expect(de.findings.map((f) => code(f.message))).toEqual(['NO-LOCALIZATIONS']);
    const dflt = await runTemp(files);
    expect(dflt.findings.map((f) => code(f.message))).toContain('WRONG-LANGUAGE');
  });

  it('skips with a reason', () => {
    const ctx = (files: Record<string, string>) => createContext(tempProject(files));
    expect(i18nPermissionStrings.applies(ctx({ 'README.md': 'x' }))).toBe('no iOS Info.plist');
    expect(i18nPermissionStrings.applies(ctx({ 'ios/App/App/Info.plist': plist({}) }))).toBe('no NS*UsageDescription keys declared');
    expect(i18nPermissionStrings.applies(ctx({ 'ios/App/App/Info.plist': 'bplist00\u0001' }))).toBe('Info.plist is a binary plist and cannot be read as text');
  });
});

describe('plist text parsers', () => {
  it('reads usage keys, entities and string arrays', () => {
    const text = '<dict><key>NSCameraUsageDescription</key>\n<string>Scan &amp; save</string><key>NSMicrophoneUsageDescription</key><string/><key>CFBundleLocalizations</key><array><string>en</string><string>de</string></array></dict>';
    expect(plistUsageKeys(text).map((k) => [k.key, k.value])).toEqual([['NSCameraUsageDescription', 'Scan & save'], ['NSMicrophoneUsageDescription', '']]);
    expect(plistStringArray(text, 'CFBundleLocalizations')).toEqual(['en', 'de']);
  });

  it('parses strings files, comments and URLs, and rejects bad syntax', () => {
    expect([...parseStringsKeys('/* c */\n"A" = "http://x.example";\n// c\nB = "v";\n')!]).toEqual(['A', 'B']);
    expect(parseStringsKeys('"A" = "v"\n"B" = "w";')).toBeNull();
    expect([...parseStringsKeys('\u0000"\u0000A\u0000"\u0000 = "v";'.replace(/\u0000/g, ''))!]).toEqual(['A']);
  });

  it('parses xcstrings JSON and rejects garbage', () => {
    expect(parseXcStrings('{"sourceLanguage":"en"}')?.sourceLanguage).toBe('en');
    expect(parseXcStrings('nope')).toBeNull();
  });
});
