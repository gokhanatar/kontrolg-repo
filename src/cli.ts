#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ConfigError } from './config.js';
import { createContext } from './context.js';
import { renderSarif } from './report/sarif.js';
import { renderText } from './report/text.js';
import { ALL_RULES } from './rules/index.js';
import { exitCode, runRules, unknownSelectors } from './runner.js';
import type { Platform, Severity, TestRunResult } from './types.js';
import { VERSION } from './version.js';

const HELP = `kontrolg ${VERSION} — deterministic pre-ship checks for mobile apps

Usage
  kontrolg scan [dir] [options]
  kontrolg rules            list every rule
  kontrolg --version

Options
  --format text|json|sarif  output format (default: text)
  --output <file>           write the report to a file instead of stdout
  --only <ids>              comma-separated rule ids or areas (e.g. iap,store/remote-assets)
  --platform ios|android    restrict platform-specific rules (default: auto-detect)
  --fail-on error|warning|note   lowest severity that fails the run (default: error)
  --run-tests               let rules run the project's own vitest tests (off by default)
  --verbose                 show skipped rules, notes and suppressions

Exit codes
  0 pass · 2 findings at or above --fail-on · 1 a rule crashed or bad input · 3 nothing to check`;

/** NO_COLOR (no-color.org) wins; FORCE_COLOR forces colour when piped; otherwise colour only on a TTY. */
const useColor = (): boolean =>
  !process.env.NO_COLOR && (Boolean(process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') || Boolean(process.stdout.isTTY));

/** Opt-in side effect: run the target project's vitest suite for specific files. */
function vitestRunner(root: string, files: string[]): TestRunResult {
  const r = spawnSync('npx', ['--no-install', 'vitest', 'run', ...files], { cwd: root, encoding: 'utf8', timeout: 240_000 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '');
  const summary = out.match(/Tests\s+[^\n]+/)?.[0].trim() ?? `exit ${r.status}`;
  return { ok: r.status === 0, summary };
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      format: { type: 'string', default: 'text' },
      output: { type: 'string' },
      only: { type: 'string' },
      platform: { type: 'string' },
      'fail-on': { type: 'string', default: 'error' },
      'run-tests': { type: 'boolean', default: false },
      verbose: { type: 'boolean', default: false },
      version: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.version) { console.log(VERSION); return 0; }
  const [command = 'help', dir = '.'] = positionals;
  if (values.help || command === 'help') { console.log(HELP); return 0; }

  if (command === 'rules') {
    for (const r of ALL_RULES) console.log(`${r.id.padEnd(34)} ${r.severity.padEnd(8)} ${r.title}`);
    return 0;
  }
  if (command !== 'scan') { console.error(`unknown command: ${command}\n\n${HELP}`); return 1; }

  const format = values.format!;
  if (!['text', 'json', 'sarif'].includes(format)) { console.error(`--format must be text, json or sarif`); return 1; }
  const failOn = values['fail-on'] as Severity;
  if (!['error', 'warning', 'note'].includes(failOn)) { console.error('--fail-on must be error, warning or note'); return 1; }
  const platforms = values.platform ? (values.platform.split(',') as Platform[]) : undefined;
  if (platforms?.some((p) => p !== 'ios' && p !== 'android')) { console.error('--platform must be ios and/or android'); return 1; }

  const only = values.only?.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = only ? unknownSelectors(only, ALL_RULES) : [];
  if (unknown.length) {
    console.error(`--only: no rule or area named ${unknown.map((u) => `"${u}"`).join(', ')} (see: kontrolg rules)`);
    return 1;
  }

  const ctx = createContext(dir, { platforms, runTests: values['run-tests'] ? vitestRunner : undefined });
  const report = await runRules(ctx, ALL_RULES, { only });

  const body = format === 'json'
    ? JSON.stringify(report, null, 2)
    : format === 'sarif'
      ? renderSarif(report, { uriPrefix: path.relative(process.cwd(), ctx.root) })
      : renderText(report, { verbose: values.verbose, color: !values.output && useColor() });
  if (values.output) {
    fs.writeFileSync(values.output, `${body}\n`);
    if (format !== 'text') console.log(renderText(report, { color: useColor() }));
  } else {
    console.log(body);
  }
  return exitCode(report, failOn);
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (e: unknown) => {
    console.error(e instanceof ConfigError ? `config error: ${e.message}` : `kontrolg: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
