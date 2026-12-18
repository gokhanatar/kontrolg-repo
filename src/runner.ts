import { findSuppression, loadConfig, type Config } from './config.js';
import type { Finding, ProjectContext, Rule, ScanReport, Severity } from './types.js';
import { VERSION } from './version.js';

export interface RunOptions {
  /** Only run rules whose id is in this list (exact) or starts with `<prefix>/`. */
  only?: string[];
  config?: Config;
  now?: () => number;
}

/**
 * Selectors in --only that match no rule id and no area. A typo must not turn
 * into "nothing to check" and pass a CI gate silently.
 */
export function unknownSelectors(only: string[], rules: Pick<Rule, 'id'>[]): string[] {
  return only.filter((o) => !rules.some((r) => r.id === o || r.id.startsWith(`${o}/`)));
}

const matchesOnly = (id: string, only?: string[]) =>
  !only?.length || only.some((o) => id === o || id.startsWith(`${o}/`));

export async function runRules(ctx: ProjectContext, rules: Rule[], opts: RunOptions = {}): Promise<ScanReport> {
  const now = opts.now ?? Date.now;
  const started = now();
  const config = opts.config ?? loadConfig(ctx);
  const results: ScanReport['results'] = [];

  for (const rule of rules) {
    const { applies: _a, check: _c, ...meta } = rule;
    const level = config.rules[rule.id];
    if (!matchesOnly(rule.id, opts.only)) continue;
    if (level === 'off') {
      results.push({ rule: meta, status: 'skipped', skippedReason: 'disabled in .kontrolg.json', findings: [], suppressed: [], notes: [] });
      continue;
    }
    const applies = rule.applies(ctx);
    if (applies !== true) {
      results.push({ rule: meta, status: 'skipped', skippedReason: applies || 'not applicable', findings: [], suppressed: [], notes: [] });
      continue;
    }
    try {
      const out = await rule.check(ctx);
      const findings: Finding[] = [];
      const suppressed: Array<Finding & { reason: string }> = [];
      for (const raw of out.findings) {
        const f: Finding = { ...raw, ruleId: rule.id, severity: (level as Severity | undefined) ?? raw.severity ?? rule.severity };
        const s = findSuppression(config, f);
        if (s) suppressed.push({ ...f, reason: s.reason });
        else findings.push(f);
      }
      results.push({ rule: meta, status: findings.length ? 'fail' : 'pass', findings, suppressed, notes: out.notes ?? [] });
    } catch (e) {
      results.push({ rule: meta, status: 'error', error: (e as Error).message, findings: [], suppressed: [], notes: [] });
    }
  }

  return {
    root: ctx.root,
    tool: { name: 'kontrolg', version: VERSION },
    startedAt: new Date(started).toISOString(),
    durationMs: now() - started,
    results,
  };
}

const RANK: Record<Severity, number> = { note: 0, warning: 1, error: 2 };

/**
 * Exit-code contract: 0 nothing at/above the threshold · 2 findings at/above it ·
 * 1 a rule crashed (a crashed check is never a pass) · 3 no rule applied at all.
 */
export function exitCode(report: ScanReport, failOn: Severity = 'error'): 0 | 1 | 2 | 3 {
  if (report.results.some((r) => r.status === 'error')) return 1;
  if (!report.results.some((r) => r.status === 'pass' || r.status === 'fail')) return 3;
  const blocking = report.results.some((r) => r.findings.some((f) => RANK[f.severity] >= RANK[failOn]));
  return blocking ? 2 : 0;
}
