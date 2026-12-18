import { describe, expect, it } from 'vitest';
import { createContext } from '../../src/context.js';
import { releaseWhatsNew } from '../../src/rules/release-whats-new.js';
import { runRules } from '../../src/runner.js';
import { runFixture, tempProject } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(releaseWhatsNew, `release-whats-new/${dir}`);
const code = (m: string) => m.split(' ')[0];
const pbx = (v: string) => `MARKETING_VERSION = ${v};`;

async function runTemp(files: Record<string, string>) {
  const ctx = createContext(tempProject(files));
  return (await runRules(ctx, [releaseWhatsNew], { config: { rules: {}, suppress: [] } })).results[0]!;
}

describe('release/whats-new', () => {
  it('flags a stale version, missing sections and translations, missing item text, no first-install guard, showModal and undefined CSS variables', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const byCode = (c: string) => r.findings.filter((f) => code(f.message) === c);
    expect(byCode('VERSION-MISMATCH')[0]!.message).toContain('constant "1.1" is not iOS MARKETING_VERSION "1.2"');
    expect(byCode('VERSION-MISMATCH')[0]!.line).toBe(1);
    expect(byCode('MISSING-SECTION').map((f) => f.message.match(/whatsNew\.(\w+)/)![1]).sort()).toEqual(['cta', 'pro', 'promise']);
    const tr = byCode('MISSING-TRANSLATION');
    expect(tr).toHaveLength(1);
    expect(tr[0]!.file).toBe('src/i18n/de.json');
    expect(tr[0]!.message).toContain('title');
    expect(byCode('ITEM-WITHOUT-TEXT')[0]!.message).toContain('sync');
    expect(byCode('NO-FIRST-INSTALL-GUARD')).toHaveLength(1);
    const modal = byCode('SHOWMODAL-NO-FALLBACK')[0]!;
    expect(modal.file).toBe('src/whatsNew.ts');
    expect(modal.line).toBe(7);
    expect(byCode('UNDEFINED-CSS-VAR')[0]!.message).toContain('--wn-accent');
    expect(r.findings.every((f) => f.severity === 'warning' && f.fix)).toBe(true);
  });

  it('does not count platform overlay files (de.android.json) as languages', async () => {
    const r = await run('bad');
    expect(r.notes.join(' ')).toContain('2/2 language file(s) have whatsNew');
    expect(r.findings.some((f) => f.file?.endsWith('de.android.json'))).toBe(false);
    const good = await run('good');
    expect(good.notes.join(' ')).toContain('2/2 language file(s) have whatsNew; 2 item(s)');
  });

  it('passes a complete screen; 1.2 matches versionName 1.2.0 and the showModal check is present', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('flags a missing screen once the app is past its first release', async () => {
    const r = await runTemp({ 'ios/App/App.xcodeproj/project.pbxproj': pbx('1.4'), 'src/main.ts': 'export {};\n' });
    expect(r.findings.map((f) => code(f.message))).toEqual(['NO-WHATS-NEW']);
  });

  it('reports a version mismatch against the Android versionName', async () => {
    const files = {
      'android/app/build.gradle': 'versionName "2.0"\n',
      'src/whatsNew.ts': "export const WHATS_NEW_VERSION = '1.9';\nconst k = 'lastSeenVersion'; const first = 'firstInstall';\n",
      'src/i18n/en.json': JSON.stringify({ whatsNew: { title: 't', promise: 'p', cta: 'ok', items: { a: { title: 'x' } } } }),
    };
    const r = await runTemp(files);
    expect(r.findings.map((f) => f.message)).toEqual([expect.stringContaining('Android versionName "2.0"')]);
  });

  it('skips with a reason', async () => {
    const ctx = (files: Record<string, string>) => createContext(tempProject(files));
    expect(releaseWhatsNew.applies(ctx({ 'ios/App/App.xcodeproj/project.pbxproj': pbx('1.3') }))).toContain('no src/ web sources');
    expect(releaseWhatsNew.applies(ctx({ 'ios/App/App.xcodeproj/project.pbxproj': pbx('1.0'), 'src/a.ts': 'export {};' }))).toContain('first release');
    expect(releaseWhatsNew.applies(ctx({ 'src/a.ts': 'export {};' }))).toContain('first release');
  });

  it('breaks ties between project files toward the shallowest file', async () => {
    const r = await runTemp({
      'ios/App/App.xcodeproj/project.pbxproj': pbx('1.8'),
      'ios/App/Stray/App.xcodeproj/project.pbxproj': pbx('1.0'),
      'src/a.ts': 'export {};\n',
    });
    expect(r.findings.map((f) => code(f.message))).toEqual(['NO-WHATS-NEW']);
  });
});
