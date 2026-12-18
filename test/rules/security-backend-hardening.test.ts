import { describe, expect, it } from 'vitest';
import { createContext } from '../../src/context.js';
import { runRules } from '../../src/runner.js';
import { securityBackendHardening } from '../../src/rules/security-backend-hardening.js';
import { runFixture, tempProject } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(securityBackendHardening, `security-backend-hardening/${dir}`);
const codes = (r: Awaited<ReturnType<typeof run>>) => r.findings.map((f) => f.message.split(' ')[0]).sort();
const FB = JSON.stringify({ firestore: { rules: 'firestore.rules' }, functions: { source: 'functions' } });
const scan = async (files: Record<string, string>) => {
  const r = await runRules(createContext(tempProject(files)), [securityBackendHardening], { config: { rules: {}, suppress: [] } });
  return r.results[0]!;
};

describe('security/backend-hardening', () => {
  it('flags every failing check in a bad project', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    expect(codes(r)).toEqual(['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7']);
    const b1 = r.findings.find((f) => f.message.startsWith('B1'))!;
    expect(b1.severity).toBe('error');
    expect(b1.file).toBe('firestore.rules');
    expect(b1.line).toBe(5);
    expect(b1.evidence).toBe('allow write: if true;');
    expect(r.findings.find((f) => f.message.startsWith('B2'))!.evidence).toContain('timestamp.date(');
    expect(r.findings.find((f) => f.message.startsWith('B4'))!.severity).toBe('warning');
    expect(r.findings.every((f) => f.fix)).toBe(true);
  });

  it('passes a hardened project and notes the unchecked budget alert and public reads', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
    expect(r.notes.join('\n')).toContain('public read rule');
    expect(r.notes.join('\n')).toContain('B8');
  });

  it('is skipped without firebase.json', async () => {
    const r = await run('no-firebase');
    expect(r.status).toBe('skipped');
    expect(r.skippedReason).toBe('no firebase.json (no Firebase backend)');
  });

  it('reports missing rules files', async () => {
    const r = await scan({ 'firebase.json': FB });
    expect(r.findings.find((f) => f.message.startsWith('B1'))!.message).toContain('is missing');
  });

  it('accepts a per-function maxInstances instead of a global cap, and rejects a partial cap', async () => {
    const rules = "service cloud.firestore { match /d/{x} { allow read: if request.auth != null; } }";
    const base = { 'firebase.json': FB, 'firestore.rules': rules, 'package.json': '{}' };
    const full = await scan({ ...base, 'functions/src/index.ts': "export const a = onCall({ maxInstances: 5 }, () => 1);\nexport const b = onRequest({ maxInstances: 5 }, () => 1);\n" });
    expect(codes(full)).not.toContain('B3');
    const partial = await scan({ ...base, 'functions/src/index.ts': "export const a = onCall({ maxInstances: 5 }, () => 1);\nexport const b = onRequest(() => 1);\n" });
    expect(codes(partial)).toContain('B3');
  });

  it('accepts a rules pattern built from the app name as a reserved-name check', async () => {
    const rules = "service cloud.firestore { match /d/{x} { allow write: if !request.resource.data.username.matches('.*zet.*'); } }";
    const files = { 'firebase.json': FB, 'firestore.rules': rules, 'capacitor.config.json': '{ "appName": "Zeta Notes" }', 'package.json': '{}' };
    expect(codes(await scan(files))).not.toContain('B5');
    const without = await scan({ ...files, 'firestore.rules': "service cloud.firestore { match /d/{x} { allow write: if request.resource.data.username is string; } }" });
    expect(codes(without)).toContain('B5');
  });
});
