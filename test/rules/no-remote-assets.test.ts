import { describe, expect, it } from 'vitest';
import { noRemoteAssets } from '../../src/rules/no-remote-assets.js';
import { runFixture } from '../helpers/fixture.js';

describe('assets/no-remote-assets', () => {
  it('flags remote images, CSS url() and web fonts', async () => {
    const r = await runFixture(noRemoteAssets, 'no-remote-assets/bad');
    expect(r.status).toBe('fail');
    const messages = r.findings.map((f) => `${f.file}: ${f.message}`);
    expect(messages).toEqual(expect.arrayContaining([
      'src/Promo.tsx: remote file (image/font/audio/video)',
      'src/Promo.tsx: <img> with a remote src',
      'src/Promo.tsx: CSS url() pointing at the network',
      'src/fonts.css: image/font CDN',
    ]));
    expect(r.findings.every((f) => f.line && f.line > 0)).toBe(true);
  });

  it('passes bundled assets and allows data API URLs', async () => {
    const r = await runFixture(noRemoteAssets, 'no-remote-assets/good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
  });
});
