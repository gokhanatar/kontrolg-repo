import { describe, expect, it } from 'vitest';
import { createContext } from '../../src/context.js';
import { layoutSafeArea } from '../../src/rules/layout-safe-area.js';
import { runRules } from '../../src/runner.js';
import { runFixture, tempProject } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(layoutSafeArea, `layout-safe-area/${dir}`);
const code = (m: string) => m.split(' ')[0];

async function runTemp(files: Record<string, string>) {
  const ctx = createContext(tempProject(files));
  return (await runRules(ctx, [layoutSafeArea], { config: { rules: {}, suppress: [] } })).results[0]!;
}

const HTML_OK = '<meta name="viewport" content="width=device-width, viewport-fit=cover">';
const IOS = { 'ios/App/App/Info.plist': '<plist/>' };

describe('layout/safe-area', () => {
  it('flags every static safe-area problem in the bad project', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const codes = new Set(r.findings.map((f) => code(f.message)));
    expect([...codes].sort()).toEqual([
      'ANDROID-BAR-COLOR', 'CONTENT-INSET', 'FIXED-BOTTOM-NO-INSET', 'FIXED-PAGE-TOP-PADDING', 'FIXED-TOP-NO-INSET', 'FLOATING-BOTTOM',
      'FULLSCREEN-PANEL', 'NO-ANDROID-FALLBACK', 'NO-TOP-INSET', 'NO-VIEWPORT-FIT', 'SIDE-PANEL-NO-INSET', 'STATUS-BAR-STYLE',
      'UNDEFINED-SAFE-CLASS', 'UNDEFINED-SAFE-VAR',
    ]);
    const at = (c: string) => r.findings.find((f) => code(f.message) === c)!;
    expect(at('NO-VIEWPORT-FIT').file).toBe('index.html');
    expect(at('CONTENT-INSET').file).toBe('capacitor.config.json');
    expect(at('CONTENT-INSET').message).toContain("'automatic'");
    expect(at('UNDEFINED-SAFE-CLASS')).toMatchObject({ file: 'src/Nav.tsx', line: 7 });
    expect(at('UNDEFINED-SAFE-CLASS').message).toContain('pb-safe');
    expect(at('UNDEFINED-SAFE-VAR').message).toContain('--safe-b');
    expect(at('NO-ANDROID-FALLBACK')).toMatchObject({ file: 'src/styles.css', line: 3 });
    expect(at('FIXED-BOTTOM-NO-INSET')).toMatchObject({ file: 'src/Nav.tsx', line: 2 });
    expect(at('FIXED-TOP-NO-INSET').file).toBe('src/Header.tsx');
    expect(at('SIDE-PANEL-NO-INSET').file).toBe('src/Panel.tsx');
    expect(at('FLOATING-BOTTOM').file).toBe('src/Fab.tsx');
    expect(at('FULLSCREEN-PANEL').file).toBe('src/Overlay.tsx');
    expect(r.findings.filter((f) => f.severity === 'warning').map((f) => code(f.message)).sort())
      .toEqual(['ANDROID-BAR-COLOR', 'FIXED-PAGE-TOP-PADDING', 'FLOATING-BOTTOM', 'FULLSCREEN-PANEL']);
    expect(r.findings.every((f) => f.fix)).toBe(true);
  });

  it('passes a project that pads with the insets, has the Android fallback and styles the status bar', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('treats a safe-area-ok comment as a deliberate exception', async () => {
    const r = await runTemp({
      'index.html': HTML_OK, ...IOS,
      'src/A.tsx': '// safe-area-ok: decorative strip\nexport const A = () => <div className="fixed bottom-0 h-1" />;',
    });
    expect(r.findings.map((f) => code(f.message))).toEqual(['NO-TOP-INSET']);
  });

  it('accepts a style attribute that uses the inset next to the fixed element', async () => {
    const r = await runTemp({
      'index.html': HTML_OK, ...IOS,
      'src/A.tsx': 'export const A = () => (\n  <div className="fixed bottom-0" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} />\n);\nconst top = "pt-safe";',
      'src/s.css': '.pt-safe { padding-top: env(safe-area-inset-top); }',
    });
    expect(r.findings).toEqual([]);
  });

  it('warns about a safe-area utility plugin and an old Capacitor on Android 15', async () => {
    const r = await runTemp({
      'index.html': HTML_OK, ...IOS,
      'package.json': JSON.stringify({ devDependencies: { 'tailwindcss-safe-area': '^1.0.0' } }),
      'node_modules/@capacitor/core/package.json': JSON.stringify({ version: '7.4.0' }),
      'android/app/build.gradle': 'targetSdkVersion 35\nminSdkVersion 35',
      'src/s.css': '.page { padding-top: env(safe-area-inset-top, 0px); }',
    });
    expect(r.findings.map((f) => code(f.message)).sort()).toEqual(['CAPACITOR-NO-INSET-INJECTION', 'NO-ANDROID-FALLBACK', 'TAILWIND-PLUGIN-ENV-ONLY']);
  });

  it('caps the Android fallback findings and notes the total', async () => {
    const css = Array.from({ length: 25 }, (_, i) => `.a${i} { padding-top: env(safe-area-inset-top, 0px); }`).join('\n');
    const r = await runTemp({ 'index.html': HTML_OK, 'android/app/build.gradle': 'targetSdkVersion 35', 'src/s.css': css });
    expect(r.findings.filter((f) => code(f.message) === 'NO-ANDROID-FALLBACK')).toHaveLength(20);
    expect(r.notes.join(' ')).toContain('25 places in total');
  });

  it('is skipped without a mobile project or without a web layer', async () => {
    const web = await runTemp({ 'index.html': HTML_OK });
    expect(web.status).toBe('skipped');
    expect(web.skippedReason).toBe('no iOS or Android project');
    const native = await runTemp({ 'ios/App/App/AppDelegate.swift': 'import UIKit' });
    expect(native.status).toBe('skipped');
    expect(native.skippedReason).toBe('no web layer (native-only project)');
  });
});
