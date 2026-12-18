import { describe, expect, it } from 'vitest';
import { reviewPermissionDeniedPath } from '../../src/rules/review-permission-denied-path.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(reviewPermissionDeniedPath, `review-permission-denied-path/${dir}`);

describe('review/permission-denied-path', () => {
  it('flags a pending permission call without timeout, a missing failure delegate and an untimed geolocation call', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const codes = r.findings.map((f) => f.message.split(' ')[0]).sort();
    expect(codes).toEqual(['GEOLOCATION-NO-TIMEOUT', 'LOCATION-NO-FAILURE', 'PERMISSION-WAIT-NATIVE']);
    const geo = r.findings.find((f) => f.message.startsWith('GEOLOCATION-NO-TIMEOUT'))!;
    expect(geo.file).toBe('src/geo.ts');
    expect(geo.line).toBe(2);
    const wait = r.findings.find((f) => f.message.startsWith('PERMISSION-WAIT-NATIVE'))!;
    expect(wait.file).toBe('ios/App/App/LocationPlugin.swift');
    expect(r.findings.every((f) => f.severity === 'warning' && f.fix)).toBe(true);
  });

  it('passes when every path settles', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
  });
});
