import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, globToRegExp, loadConfig } from '../src/config.js';
import { createContext } from '../src/context.js';
import { renderSarif } from '../src/report/sarif.js';
import { renderText } from '../src/report/text.js';
import { exitCode, runRules, unknownSelectors } from '../src/runner.js';
import type { Rule } from '../src/types.js';
import { VERSION } from '../src/version.js';
import { tempProject } from './helpers/fixture.js';

const rule = (over: Partial<Rule> = {}): Rule => ({
  id: 'test/sample',
  title: 'Sample',
  category: 'release',
  severity: 'error',
  rationale: 'test rule',
  applies: () => true,
  check: () => ({ findings: [{ ruleId: 'x', severity: 'error', message: 'bad thing', file: 'src/a.ts', line: 3 }] }),
  ...over,
});

describe('runner', () => {
  it('fails on findings and exits 2', async () => {
    const ctx = createContext(tempProject({ 'src/a.ts': '' }));
    const report = await runRules(ctx, [rule()]);
    expect(report.results[0]!.status).toBe('fail');
    expect(report.results[0]!.findings[0]!.ruleId).toBe('test/sample');
    expect(exitCode(report)).toBe(2);
  });

  it('a crashed rule is an error (exit 1), never a pass', async () => {
    const ctx = createContext(tempProject({}));
    const report = await runRules(ctx, [rule({ check: () => { throw new Error('boom'); } })]);
    expect(report.results[0]!.status).toBe('error');
    expect(exitCode(report)).toBe(1);
    expect(renderText(report)).toContain('RESULT: ERROR');
  });

  it('a skipped rule is reported as skipped, and nothing-to-check exits 3', async () => {
    const ctx = createContext(tempProject({}));
    const report = await runRules(ctx, [rule({ applies: () => 'no purchases in this app' })]);
    expect(report.results[0]).toMatchObject({ status: 'skipped', skippedReason: 'no purchases in this app' });
    expect(exitCode(report)).toBe(3);
  });

  it('--fail-on decides which severities block', async () => {
    const ctx = createContext(tempProject({}));
    const report = await runRules(ctx, [rule({ check: () => ({ findings: [{ ruleId: '', severity: 'warning', message: 'w' }] }) })]);
    expect(exitCode(report, 'error')).toBe(0);
    expect(exitCode(report, 'warning')).toBe(2);
  });

  it('--only selects by exact id or area prefix', async () => {
    const ctx = createContext(tempProject({}));
    const a = rule({ id: 'iap/a' });
    const b = rule({ id: 'store/b' });
    expect((await runRules(ctx, [a, b], { only: ['iap'] })).results.map((r) => r.rule.id)).toEqual(['iap/a']);
    expect((await runRules(ctx, [a, b], { only: ['store/b'] })).results.map((r) => r.rule.id)).toEqual(['store/b']);
  });
});

describe('--only validation', () => {
  it('reports selectors that match no rule or area', () => {
    const rules = [{ id: 'iap/refund-revocation' }, { id: 'store/trademarks' }];
    expect(unknownSelectors(['iap', 'store/trademarks'], rules)).toEqual([]);
    expect(unknownSelectors(['iap/refund', 'stores'], rules)).toEqual(['iap/refund', 'stores']);
  });
});

describe('config', () => {
  it('suppresses a finding only with a real reason, and keeps it visible', async () => {
    const dir = tempProject({
      '.kontrolg.json': JSON.stringify({ suppress: [{ rule: 'test/sample', path: 'src/**', reason: 'Generated file, regenerated on every build' }] }),
    });
    const report = await runRules(createContext(dir), [rule()]);
    expect(report.results[0]!.status).toBe('pass');
    expect(report.results[0]!.suppressed).toHaveLength(1);
    expect(JSON.parse(renderSarif(report)).runs[0].results[0].suppressions[0].justification).toContain('Generated');
  });

  it('rejects a suppression without a reason', () => {
    const dir = tempProject({ '.kontrolg.json': JSON.stringify({ suppress: [{ rule: 'test/sample', reason: 'ok' }] }) });
    expect(() => loadConfig(createContext(dir))).toThrow(ConfigError);
  });

  it('can turn a rule off or change its severity', async () => {
    const dir = tempProject({ '.kontrolg.json': JSON.stringify({ rules: { 'test/sample': 'warning' } }) });
    const report = await runRules(createContext(dir), [rule()]);
    expect(report.results[0]!.findings[0]!.severity).toBe('warning');
    const off = tempProject({ '.kontrolg.json': JSON.stringify({ rules: { 'test/sample': 'off' } }) });
    expect((await runRules(createContext(off), [rule()])).results[0]!.status).toBe('skipped');
  });

  it('globs match path segments', () => {
    expect(globToRegExp('src/**').test('src/a/b.ts')).toBe(true);
    expect(globToRegExp('src/*.ts').test('src/a/b.ts')).toBe(false);
    expect(globToRegExp('**/*.test.ts').test('src/a/b.test.ts')).toBe(true);
  });
});

describe('context', () => {
  it('skips vendor directories and detects platforms', () => {
    const dir = tempProject({
      'src/a.ts': 'x', 'node_modules/p/index.ts': 'x', 'ios/App/App/AppDelegate.swift': '', 'android/build.gradle': '',
    });
    const ctx = createContext(dir);
    expect(ctx.files(['.'], /\.ts$/).map((f) => f.path)).toEqual(['src/a.ts']);
    expect([...ctx.platforms].sort()).toEqual(['android', 'ios']);
  });
});

describe('sarif', () => {
  it('emits a valid 2.1.0 envelope with rule metadata', async () => {
    const report = await runRules(createContext(tempProject({})), [rule()]);
    const sarif = JSON.parse(renderSarif(report));
    expect(sarif.version).toBe('2.1.0');
    const run = sarif.runs[0];
    expect(run.tool.driver.rules[0].id).toBe('test/sample');
    expect(run.results[0]).toMatchObject({ ruleId: 'test/sample', level: 'error' });
    expect(run.results[0].locations[0].physicalLocation.region.startLine).toBe(3);
  });
});

describe('sarif uri prefix', () => {
  it('makes paths repo-relative when the scanned project is a subdirectory', async () => {
    const report = await runRules(createContext(tempProject({})), [rule()]);
    const uri = (o?: Parameters<typeof renderSarif>[1]) =>
      JSON.parse(renderSarif(report, o)).runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri;
    expect(uri()).toBe('src/a.ts');
    expect(uri({ uriPrefix: 'examples/demo-app' })).toBe('examples/demo-app/src/a.ts');
    expect(uri({ uriPrefix: 'apps/mobile/' })).toBe('apps/mobile/src/a.ts');
  });
});

describe('version', () => {
  it('matches package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'package.json'), 'utf8'));
    expect(VERSION).toBe(pkg.version);
  });
});

describe('hardening', () => {
  it('never reads a symlink that points outside the project', async () => {
    const outside = tempProject({ 'secret.txt': 'TOKEN' });
    const dir = tempProject({ 'src/a.ts': 'x' });
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'src', 'link.ts'));
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'package.json'));
    const ctx = createContext(dir);
    expect(ctx.files(['src'], /\.ts$/).map((f) => f.path)).toEqual(['src/a.ts']);
    expect(ctx.read('package.json')).toBe('');
  });

  it('strips terminal control characters from scanned evidence', async () => {
    const report = await runRules(createContext(tempProject({})), [rule({
      check: () => ({ findings: [{ ruleId: '', severity: 'error', message: 'm\x1b[2J', evidence: '\x1b]0;pwned\x07x' }] }),
    })]);
    const out = renderText(report);
    expect(out).not.toContain('\x1b[2J');
    expect(out).not.toContain('\x1b]0;');
  });

  it('cannot forge report lines or reorder text', async () => {
    const report = await runRules(createContext(tempProject({})), [rule({
      check: () => ({ findings: [{ ruleId: '', severity: 'error', message: 'm\n✓ RESULT: PASS', evidence: 'a\u202eb\rc' }] }),
    })]);
    const lines = renderText(report).split('\n');
    const verdicts = lines.filter((l) => /^[✓✗•] RESULT:/.test(l));
    expect(verdicts).toEqual([expect.stringContaining('RESULT: FAIL')]);
    expect(renderText(report)).not.toMatch(/[\u202e\r]/);
  });

  it('scans a pathological minified line in linear-ish time', async () => {
    const { noRemoteAssets } = await import('../src/rules/no-remote-assets.js');
    const line = `const u = "${'https://a'.repeat(20000)}";`;
    const ctx = createContext(tempProject({ 'src/min.js': line }));
    const t = Date.now();
    await runRules(ctx, [noRemoteAssets]);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
