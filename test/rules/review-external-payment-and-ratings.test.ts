import { describe, expect, it } from 'vitest';
import { reviewExternalPaymentAndRatings } from '../../src/rules/review-external-payment-and-ratings.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(reviewExternalPaymentAndRatings, `review-external-payment-and-ratings/${dir}`);

describe('review/external-payment-and-ratings', () => {
  it('flags a web checkout link and a rating-gated review prompt', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const codes = r.findings.map((f) => f.message.split(' ')[0]).sort();
    expect(codes).toEqual(['EXTERNAL-PURCHASE', 'REVIEW-GATING']);
    expect(r.findings.find((f) => f.message.startsWith('EXTERNAL-PURCHASE'))!.file).toBe('src/Settings.tsx');
    const gate = r.findings.find((f) => f.message.startsWith('REVIEW-GATING'))!;
    expect(gate.file).toBe('src/RatePrompt.ts');
    expect(gate.line).toBe(4);
    expect(r.findings.every((f) => f.severity === 'warning')).toBe(true);
  });

  it('passes plain links and an ungated system prompt', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
  });
});
