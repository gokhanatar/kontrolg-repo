import { describe, expect, it } from 'vitest';
import { createContext } from '../../src/context.js';
import { runRules } from '../../src/runner.js';
import { reviewHiddenFeatures } from '../../src/rules/review-hidden-features.js';
import { runFixture, tempProject } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(reviewHiddenFeatures, `review-hidden-features/${dir}`);

const code = (m: string) => m.split(' ')[0];

describe('review/hidden-features', () => {
  it('flags every hidden-behaviour check in a bad project', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const byCode = new Map(r.findings.map((f) => [code(f.message), f]));
    for (const c of [
      'ENV-FORCE-UNLOCK', 'REVIEW-DETECTION', 'QUERY-MODE', 'STAFF-GRANT', 'DEBUG-MENU', 'LOCAL-ENTITLEMENT',
      'STAFF-ENTITLEMENT-WRITE', 'JS-OBFUSCATION', 'LIVE-UPDATE', 'REMOTE-APP-URL', 'VARIANT-LEAK', 'BUNDLE-OBFUSCATED',
    ]) expect(byCode.has(c), c).toBe(true);
    expect(r.findings.every((f) => f.fix && f.evidence)).toBe(true);
  });

  it('maps BLOCK to error and CONFIRM to warning', async () => {
    const r = await run('bad');
    const sev = (c: string) => r.findings.find((f) => code(f.message) === c)!.severity;
    for (const c of ['ENV-FORCE-UNLOCK', 'REVIEW-DETECTION', 'QUERY-MODE', 'STAFF-GRANT', 'JS-OBFUSCATION', 'REMOTE-APP-URL', 'VARIANT-LEAK', 'BUNDLE-OBFUSCATED']) {
      expect(sev(c), c).toBe('error');
    }
    for (const c of ['DEBUG-MENU', 'LOCAL-ENTITLEMENT', 'STAFF-ENTITLEMENT-WRITE', 'LIVE-UPDATE']) expect(sev(c), c).toBe('warning');
  });

  it('reports file and line, and reads the production bundle', async () => {
    const r = await run('bad');
    const q = r.findings.find((f) => f.message.startsWith('QUERY-MODE'))!;
    expect(q.file).toBe('src/unlock.ts');
    expect(q.line).toBe(8);
    const leak = r.findings.find((f) => f.message.startsWith('VARIANT-LEAK'))!;
    expect(leak.file).toBe('dist/assets/index.js');
    const url = r.findings.find((f) => f.message.startsWith('REMOTE-APP-URL'))!;
    expect(url.file).toBe('capacitor.config.ts');
    expect(url.line).toBe(4);
  });

  it('ignores development-only code, env-driven server urls and Swift #if DEBUG regions', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('notes a missing production bundle for web projects', async () => {
    const r = await run('good');
    expect(r.notes.join(' ')).toContain('no production bundle');
  });

  it('is skipped when there is no application source', async () => {
    const dir = tempProject({ 'README.md': '# empty' });
    const r = (await runRules(createContext(dir), [reviewHiddenFeatures], { config: { rules: {}, suppress: [] } })).results[0]!;
    expect(r.status).toBe('skipped');
    expect(r.skippedReason).toBe('no application source or production bundle found');
  });
});
