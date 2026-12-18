import { describe, expect, it } from 'vitest';
import { iosWidgetConfig } from '../../src/rules/ios-widget-config.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(iosWidgetConfig, `ios-widget-config/${dir}`);
const code = (m: string) => m.split(' ')[0];

describe('ios/widget-config', () => {
  it('flags different groups, a group name outside the entitlements and a missing timeline reload', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    expect(r.findings.map((f) => code(f.message)).sort()).toEqual(['GROUP-MISMATCH', 'GROUP-NOT-IN-ENTITLEMENTS', 'NO-TIMELINE-RELOAD']);
    const lit = r.findings.find((f) => code(f.message) === 'GROUP-NOT-IN-ENTITLEMENTS')!;
    expect(lit.file).toBe('ios/App/StatusWidget/StatusWidget.swift');
    expect(lit.line).toBe(2);
    expect(lit.message).toContain('group.example.app');
    expect(lit.message).toContain('group.example.widget');
    expect(r.findings.every((f) => f.severity === 'error' && f.fix)).toBe(true);
  });

  it('flags entitlements without an App Group on either target', async () => {
    const r = await run('bad-no-groups');
    expect(r.findings.map((f) => code(f.message)).sort()).toEqual(['APP-NO-APP-GROUP', 'GROUP-NOT-IN-ENTITLEMENTS', 'WIDGET-NO-APP-GROUP']);
    expect(r.findings.find((f) => code(f.message) === 'WIDGET-NO-APP-GROUP')!.file).toBe('ios/App/StatusWidget/StatusWidget.entitlements');
  });

  it('flags a shared group that the widget never reads and the app never writes', async () => {
    const r = await run('bad-unused');
    expect(r.findings.map((f) => code(f.message)).sort()).toEqual(['APP-NOT-WRITING-GROUP', 'WIDGET-NOT-READING-GROUP']);
  });

  it('passes a widget and an app that share one group and reload the timelines', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
    expect(r.notes.join(' ')).toContain('shared App Group: group.example.shared');
  });

  it('passes a static widget that reads no shared data', async () => {
    const r = await run('static');
    expect(r.findings).toEqual([]);
    expect(r.notes.join(' ')).toContain('static widget');
  });

  it('is skipped when there is no WidgetKit extension', async () => {
    const r = await run('none');
    expect(r.status).toBe('skipped');
    expect(r.skippedReason).toBe('no WidgetKit extension');
  });
});
