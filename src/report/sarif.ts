import type { ScanReport, Severity } from '../types.js';

/**
 * SARIF 2.1.0 — the format GitHub code scanning ingests
 * (github/codeql-action/upload-sarif). Suppressed findings are emitted with an
 * `inSource`-style suppression so the justification stays visible in the UI.
 */
const LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = { error: 'error', warning: 'warning', note: 'note' };

export function renderSarif(report: ScanReport, docsBase = 'https://github.com/gokhanatar/kontrolg-repo/blob/main/docs/rules'): string {
  const rules = report.results.map((r) => ({
    id: r.rule.id,
    name: r.rule.id.replace(/[/-](\w)/g, (_, ch: string) => ch.toUpperCase()),
    shortDescription: { text: r.rule.title },
    fullDescription: { text: r.rule.rationale },
    helpUri: `${docsBase}/${r.rule.id.replace('/', '-')}.md`,
    defaultConfiguration: { level: LEVEL[r.rule.severity] },
    properties: { category: r.rule.category, tags: [r.rule.category, ...(r.rule.references ?? [])] },
  }));
  const index = new Map(rules.map((r, i) => [r.id, i]));

  const toResult = (f: ScanReport['results'][number]['findings'][number], suppression?: string) => ({
    ruleId: f.ruleId,
    ruleIndex: index.get(f.ruleId),
    level: LEVEL[f.severity],
    message: { text: f.fix ? `${f.message} Fix: ${f.fix}` : f.message },
    locations: [{
      physicalLocation: {
        artifactLocation: { uri: f.file ?? '.', uriBaseId: '%SRCROOT%' },
        ...(f.line ? { region: { startLine: f.line, ...(f.evidence ? { snippet: { text: f.evidence } } : {}) } } : {}),
      },
    }],
    ...(suppression ? { suppressions: [{ kind: 'external', justification: suppression }] } : {}),
  });

  const results = report.results.flatMap((r) => [
    ...r.findings.map((f) => toResult(f)),
    ...r.suppressed.map((f) => toResult(f, f.reason)),
  ]);

  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: report.tool.name, version: report.tool.version, informationUri: 'https://github.com/gokhanatar/kontrolg-repo', rules } },
      invocations: [{
        executionSuccessful: !report.results.some((r) => r.status === 'error'),
        toolExecutionNotifications: report.results
          .filter((r) => r.status === 'error')
          .map((r) => ({ level: 'error', message: { text: `${r.rule.id} crashed: ${r.error}` } })),
      }],
      results,
    }],
  };
  return JSON.stringify(sarif, null, 2);
}
