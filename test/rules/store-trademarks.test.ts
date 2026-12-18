import { describe, expect, it } from 'vitest';
import { storeTrademarks } from '../../src/rules/store-trademarks.js';
import { buildRules, deleet, normalize, scanText } from '../../src/rules/_shared/trademark-engine.js';
import { createContext } from '../../src/context.js';
import { runFixture, tempProject } from '../helpers/fixture.js';
import { runRules } from '../../src/runner.js';

const run = (dir: string) => runFixture(storeTrademarks, `store-trademarks/${dir}`);
const summary = (r: Awaited<ReturnType<typeof run>>) => r.findings.map((f) => `${f.file}: ${f.message}`);

async function runTemp(files: Record<string, string>) {
  const ctx = createContext(tempProject(files));
  return (await runRules(ctx, [storeTrademarks], { config: { rules: {}, suppress: [] } })).results[0]!;
}

describe('store/trademarks', () => {
  it('flags marks, lookalikes, other platforms, Apple names and reference apps in every shipped text', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const msgs = summary(r);
    const has = (s: string) => expect(msgs.some((m) => m.includes(s)), `${s}\n${msgs.join('\n')}`).toBe(true);
    // app name in capacitor config (trademark)
    has('capacitor.config.json: appName: "tetris" is flagged as third-party trademark');
    // display name in Info.plist (lookalike suffix rule)
    has('ios/App/App/Info.plist: CFBundleDisplayName: "fruit saga" is flagged as lookalike of a known mark');
    // android in-app string vs block list (reference app)
    has('strings.xml: intro: "acme quest" is flagged as reference app named');
    // in-app locale text vs block list
    has('src/locales/en.json: tagline: "acme quest" is flagged as reference app named');
    // App Store text: Apple name in a strict field, digit trick in keywords, plural and platform in description
    has('fastlane/metadata/en-US/subtitle.txt: subtitle: "iPhone" is flagged as Apple product name');
    has('fastlane/metadata/en-US/keywords.txt: keywords: "t3tr1s" is flagged as third-party trademark');
    has('fastlane/metadata/en-US/description.txt: description: "iPhones" is flagged as Apple product name');
    has('fastlane/metadata/en-US/description.txt: description: "android" is flagged as other platform named');
    // non-Latin spelling
    has('fastlane/metadata/ja/name.txt: name: "テトリス" is flagged as third-party trademark');
    // Google Play text naming the App Store
    has('fastlane/metadata/android/en-US/short_description.txt: short_description: "app store" is flagged as other platform named');
    expect(r.findings.every((f) => f.severity === 'error' && f.line && f.line > 0 && f.fix && f.evidence)).toBe(true);
    expect(r.findings.find((f) => f.file === 'fastlane/metadata/en-US/description.txt' && f.message.includes('iPhones'))?.line).toBe(2);
  });

  it('passes clean names, exact referential Apple names and the "matris" exception', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('honours trademarks.allow in .kontrolg.json', async () => {
    expect((await run('allow')).findings).toEqual([]);
    const without = await runTemp({ 'capacitor.config.json': '{"appName":"Lego Fan Club"}' });
    expect(without.findings.map((f) => f.message)).toEqual([expect.stringContaining('Lego (LEGO Group)')]);
  });

  it('checks App Store rules on iOS text and Play rules on Android text', async () => {
    const r = await runTemp({
      'fastlane/metadata/en-US/description.txt': 'Also on Android\n',
      'fastlane/metadata/android/en-US/full_description.txt': 'Also on Android\nAlso on iPad\n',
    });
    const ios = r.findings.filter((f) => f.file === 'fastlane/metadata/en-US/description.txt');
    expect(ios.map((f) => f.message)).toEqual([expect.stringContaining('Another platform named in App Store text')]);
    // Google Play text may name Android; only the iPad line is another platform.
    const play = r.findings.filter((f) => f.file === 'fastlane/metadata/android/en-US/full_description.txt');
    expect(play).toHaveLength(1);
    expect(play[0]!.line).toBe(2);
  });

  it('skips with a reason when there is no shipped text', async () => {
    const ctx = createContext(tempProject({ 'README.md': '# nothing\n' }));
    expect(storeTrademarks.applies(ctx)).toBe('no app name, locale files or store metadata found');
    const r = await runTemp({ 'README.md': '# nothing\n' });
    expect(r.status).toBe('skipped');
  });
});

describe('trademark engine', () => {
  const rules = buildRules({ store: 'ios' });
  const kinds = (text: string, opts = {}) => scanText(text, rules, opts).map((h) => `${h.kind}:${h.match}`);

  it('normalises accents and digit tricks', () => {
    expect(normalize('İSTANBUL Café')).toBe('istanbul cafe');
    expect(deleet('t3tr1s')).toBe('tetris');
    expect(deleet('10 levels')).toBe('10 levels');
  });

  it('matches separators, spaced letters and digit substitution', () => {
    expect(kinds('Candy-Crush Fun')).toContain('trademark:candy-crush');
    expect(kinds('c a n d y c r u s h')).toContain('trademark:candycrush');
    expect(kinds('T3TR1S')).toContain('trademark:t3tr1s');
  });

  it('does not report a lookalike twice and honours exceptions', () => {
    expect(kinds('Tetris').filter((k) => k.startsWith('lookalike'))).toEqual([]);
    expect(kinds('Matris solver')).toEqual([]);
    expect(kinds('Megatris')).toEqual(['lookalike:megatris']);
  });

  it('applies Apple rules by field and language', () => {
    expect(kinds('Iphone case', { field: 'description', lang: 'en-US' })).toEqual(['apple:Iphone']);
    expect(kinds("the iPhone's camera", { field: 'description', lang: 'en' })).toEqual(['apple:iPhone\'s']);
    expect(kinds('iPhones', { field: 'description', lang: 'de' })).toEqual([]);
    expect(kinds('iPad Pro', { field: 'keywords' })).toEqual(['apple:iPad Pro']);
    expect(kinds('com.example.iphone', { field: 'id' })).toEqual([]);
  });

  it('supports reference apps with aliases and scripts', () => {
    const ref = buildRules({ store: 'none', only: 'reference', block: [{ name: 'Acme Quest', aliases: ['AQ Saga'], scripts: ['アクメ'] }] });
    expect(scanText('inspired by aq-saga', ref).map((h) => h.kind)).toEqual(['reference']);
    expect(scanText('アクメの冒険', ref).map((h) => h.kind)).toEqual(['reference']);
    expect(scanText('nothing here', ref)).toEqual([]);
  });
});
