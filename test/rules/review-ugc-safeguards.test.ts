import { describe, expect, it } from 'vitest';
import { reviewUgcSafeguards } from '../../src/rules/review-ugc-safeguards.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(reviewUgcSafeguards, `review-ugc-safeguards/${dir}`);

describe('review/ugc-safeguards', () => {
  it('flags user content with no safeguards and names each missing one', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    expect(r.findings).toHaveLength(1);
    const f = r.findings[0]!;
    expect(f.severity).toBe('error');
    expect(f.file).toBe('src/Feed.ts');
    expect(f.line).toBe(2);
    expect(f.message).toContain('UGC (1.2)');
    for (const s of ['report', 'block', 'filter', 'contact', 'terms']) expect(f.message).toContain(s);
  });

  it('requires an age gate for dating or anonymous chat', async () => {
    const r = await run('bad-dating');
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]!.message).toContain('DATING-ANON');
    expect(r.findings[0]!.message).toMatch(/missing safeguards: ageGate$/);
  });

  it('requires filtering and reporting for AI content generation (detected in package.json)', async () => {
    const r = await run('bad-ai');
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]!.message).toContain('AI-CONTENT');
    expect(r.findings[0]!.message).toMatch(/missing safeguards: filter, report$/);
    expect(r.findings[0]!.file).toBe('package.json');
  });

  it('passes when every safeguard is present in source', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.notes.join(' ')).toContain('UGC');
  });

  it('accepts safeguards that appear only in i18n files', async () => {
    const r = await run('good-i18n');
    expect(r.findings).toEqual([]);
  });
});
