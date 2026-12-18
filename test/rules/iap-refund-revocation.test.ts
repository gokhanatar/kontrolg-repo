import { describe, expect, it } from 'vitest';
import { iapRefundRevocation } from '../../src/rules/iap-refund-revocation.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string, opts = {}) => runFixture(iapRefundRevocation, `iap-refund-revocation/${dir}`, opts);
const codes = (r: Awaited<ReturnType<typeof run>>) => r.findings.map((f) => f.message.split(' ')[0]);

describe('iap/refund-revocation', () => {
  it('flags every missing refund safeguard in a bad project', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    expect(codes(r)).toEqual(expect.arrayContaining(['R1', 'R2', 'J1', 'J2', 'J3', 'J4a', 'J4b']));
    expect(codes(r).filter((c) => c === 'J2')).toHaveLength(2);
    const r1 = r.findings.find((f) => f.message.startsWith('R1'))!;
    expect(r1.file).toBe('ios/App/App/PurchasePlugin.swift');
    expect(r1.line).toBeGreaterThan(0);
    expect(r1.evidence).toContain('class PurchasePlugin');
    const j1 = r.findings.find((f) => f.message.startsWith('J1'))!;
    expect(j1.file).toBe('src/iap.ts');
    expect(j1.line).toBeGreaterThan(0);
    expect(j1.fix).toContain('onlyCurrentEntitlements');
    expect(r.findings.every((f) => f.severity === 'error' && f.fix)).toBe(true);
  });

  it('flags a revocation listener inside an unregistered plugin (R1 + R3)', async () => {
    const r = await run('bad-unregistered-listener');
    expect(codes(r)).toEqual(expect.arrayContaining(['R1', 'R3']));
    expect(codes(r)).not.toContain('R2');
  });

  it('flags a project that never reads purchases from the store (J0)', async () => {
    const r = await run('bad-no-store-read');
    expect(codes(r)).toEqual(['J0']);
  });

  it('flags a resume listener that does not re-read the entitlement (J3)', async () => {
    const r = await run('bad-resume-elsewhere');
    expect(codes(r)).toEqual(['J3']);
  });

  it('flags an offline test that ignores subscriptions (J4c)', async () => {
    const r = await run('bad-lifetime-only-offline');
    expect(codes(r)).toEqual(['J4c']);
  });

  it('flags missing vitest when refund tests exist (J5)', async () => {
    const r = await run('bad-no-vitest');
    expect(codes(r)).toEqual(['J5']);
    expect(r.findings[0]!.fix).toContain('npm i -D vitest');
  });

  it('passes a compliant project and notes that tests were not executed', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
    expect(r.notes).toContain('refund tests found but not executed (run with --run-tests)');
  });

  it('runs the project tests through ctx.runTests and reports a failure (J5)', async () => {
    const calls: string[][] = [];
    const failing = await run('good', { runTests: (_root: string, files: string[]) => { calls.push(files); return { ok: false, summary: '1 failed' }; } });
    expect(calls[0]).toEqual(['src/iap.spec.ts']);
    expect(codes(failing)).toEqual(['J5']);
    expect(failing.findings[0]!.message).toContain('1 failed');

    const passing = await run('good', { runTests: () => ({ ok: true, summary: '2 passed' }) });
    expect(passing.findings).toEqual([]);
    expect(passing.notes.join('\n')).toContain('J5 refund/offline tests passed: 2 passed');
  });

  it('treats RevenueCat as handling refunds itself', async () => {
    const r = await run('revenuecat');
    expect(r.findings).toEqual([]);
    expect(r.notes.join('\n')).toContain('RevenueCat');
  });

  it('is skipped when the project sells nothing', async () => {
    expect(iapRefundRevocation.applies((await import('../../src/context.js')).createContext(
      new URL('../fixtures/iap-refund-revocation/no-iap', import.meta.url).pathname))).toBe('no in-app purchase library');
    const r = await run('no-iap');
    expect(r.status).toBe('skipped');
  });
});
