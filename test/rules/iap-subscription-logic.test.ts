import { describe, expect, it } from 'vitest';
import { iapSubscriptionLogic } from '../../src/rules/iap-subscription-logic.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(iapSubscriptionLogic, `iap-subscription-logic/${dir}`);
const codes = (r: Awaited<ReturnType<typeof run>>) => r.findings.map((f) => f.message.split(' ')[0]).sort();

describe('iap/subscription-logic', () => {
  it('flags lifetime-without-renewal check, restore[0], ungated offer page and ungated trial claim', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    expect(codes(r)).toEqual(['C1e', 'C2', 'C3', 'C4']);
    const c2 = r.findings.find((f) => f.message.startsWith('C2'))!;
    expect(c2.file).toBe('src/restore.ts');
    expect(c2.line).toBe(5);
    expect(c2.evidence).toBe('return restored[0];');
    expect(r.findings.find((f) => f.message.startsWith('C3'))!.file).toBe('src/DiscountOfferPage.tsx');
    const c4 = r.findings.find((f) => f.message.startsWith('C4'))!;
    expect(c4.severity).toBe('error');
    expect(c4.file).toBe('src/Paywall.tsx');
    expect(r.findings.every((f) => f.fix)).toBe(true);
  });

  it('passes when each branch is handled', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });

  it('accepts an eligibility check that lives in Swift', async () => {
    const r = await run('good-swift-eligibility');
    expect(r.findings).toEqual([]);
  });

  it('is skipped without purchase code', async () => {
    const r = await run('no-purchase-code');
    expect(r.status).toBe('skipped');
    expect(r.skippedReason).toBe('no purchase or subscription code in src/');
  });
});
