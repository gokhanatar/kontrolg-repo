import type { ScanReport, Severity } from '../types.js';

/**
 * Make scanned content safe to print: no control characters (terminal escapes),
 * no line breaks or tabs (fake report lines), no bidi/format characters (reordered text).
 */
const clean = (s: string | undefined): string =>
  (s ?? '')
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');

const ICON: Record<Severity, string> = { error: '✗', warning: '!', note: '·' };

export interface TextOptions {
  verbose?: boolean;
  color?: boolean;
}

export function renderText(report: ScanReport, opts: TextOptions = {}): string {
  const c = (code: number, s: string) => (opts.color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const out: string[] = [];
  const counts = { error: 0, warning: 0, note: 0 };

  for (const r of report.results) {
    if (r.status === 'skipped') {
      if (opts.verbose) out.push(c(90, `  - ${r.rule.id}  skipped: ${clean(r.skippedReason)}`));
      continue;
    }
    if (r.status === 'error') {
      out.push(c(31, `  ✗ ${r.rule.id}  CRASHED: ${clean(r.error)}`));
      continue;
    }
    if (r.status === 'pass') {
      out.push(c(32, `  ✓ ${r.rule.id}`) + c(90, `  ${r.rule.title}`));
    } else {
      out.push(c(31, `  ✗ ${r.rule.id}`) + `  ${r.rule.title}`);
      for (const f of r.findings) {
        counts[f.severity]++;
        const loc = f.file ? `${f.file}${f.line ? `:${f.line}` : ''}` : '(project)';
        out.push(`      ${ICON[f.severity]} ${c(36, clean(loc))}  ${clean(f.message)}`);
        if (f.evidence) out.push(c(90, `          │ ${clean(f.evidence)}`));
        if (f.fix) out.push(c(90, `          └ fix: ${clean(f.fix)}`));
      }
    }
    if (opts.verbose) {
      for (const n of r.notes) out.push(c(90, `      note: ${clean(n)}`));
      for (const s of r.suppressed) out.push(c(90, `      suppressed ${clean(s.file)}: ${clean(s.reason)}`));
    }
  }

  const ran = report.results.filter((r) => r.status !== 'skipped').length;
  const skipped = report.results.length - ran;
  const crashed = report.results.filter((r) => r.status === 'error').length;
  const total = counts.error + counts.warning + counts.note;
  out.push('');
  out.push(c(90, `  ${ran} rule(s) ran, ${skipped} skipped, ${report.durationMs} ms`));
  const verdict = crashed
    ? c(31, `✗ RESULT: ERROR — ${crashed} rule(s) crashed; the scan is incomplete`)
    : ran === 0
      ? c(33, '• RESULT: NOTHING TO CHECK — no rule applies to this project')
      : total === 0
        ? c(32, '✓ RESULT: PASS — no findings')
        : c(31, `✗ RESULT: FAIL — ${counts.error} error(s), ${counts.warning} warning(s), ${counts.note} note(s)`);
  out.push(verdict);
  return out.join('\n');
}
