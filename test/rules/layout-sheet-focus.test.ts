import { describe, expect, it } from 'vitest';
import { layoutSheetFocus } from '../../src/rules/layout-sheet-focus.js';
import { runFixture } from '../helpers/fixture.js';

const run = (dir: string) => runFixture(layoutSheetFocus, `layout-sheet-focus/${dir}`);
const code = (m: string) => m.split(' ')[0];

describe('layout/sheet-focus', () => {
  it('flags a dialog without a portal or a close path, and focus effects that steal focus', async () => {
    const r = await run('bad');
    expect(r.status).toBe('fail');
    const by = (c: string) => r.findings.filter((f) => code(f.message) === c);
    expect(by('DIALOG-NO-PORTAL')).toHaveLength(1);
    expect(by('DIALOG-NO-PORTAL')[0]).toMatchObject({ file: 'src/RoleSheet.tsx', line: 3 });
    expect(by('DIALOG-NO-CLOSE')).toHaveLength(1);
    expect(by('FOCUS-EFFECT-NO-DEPS')[0]).toMatchObject({ file: 'src/NameBox.tsx', line: 5 });
    const cb = by('FOCUS-EFFECT-CALLBACK-DEP');
    expect(cb).toHaveLength(1);
    expect(cb[0]).toMatchObject({ file: 'src/SearchBox.tsx', line: 5 });
    expect(cb[0]!.message).toContain('[onClose]');
    expect(r.findings).toHaveLength(4);
    expect(r.findings.every((f) => f.severity === 'error' && f.fix && f.evidence)).toBe(true);
  });

  it('passes a portal dialog with a close path, a native <dialog> and stable focus effects', async () => {
    const r = await run('good');
    expect(r.findings).toEqual([]);
    expect(r.status).toBe('pass');
    expect(r.notes.join(' ')).toContain('2 dialog component(s)');
  });

  it('is skipped when there are no web sources', async () => {
    const r = await run('none');
    expect(r.status).toBe('skipped');
    expect(r.skippedReason).toBe('no web sources (tsx, jsx, ts, js, vue, svelte)');
  });
});
