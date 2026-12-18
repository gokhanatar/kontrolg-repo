import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createContext, type ContextOptions } from '../../src/context.js';
import { runRules } from '../../src/runner.js';
import type { Rule } from '../../src/types.js';

export const FIXTURES = path.join(import.meta.dirname, '..', 'fixtures');

/** Run one rule against a committed fixture directory. */
export async function runFixture(rule: Rule, rel: string, opts: ContextOptions = {}) {
  const ctx = createContext(path.join(FIXTURES, rel), opts);
  const report = await runRules(ctx, [rule], { config: { rules: {}, suppress: [] } });
  return report.results[0]!;
}

/** Build a throwaway project from an in-memory file map (for edge cases). */
export function tempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kontrolg-'));
  for (const [rel, text] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
  }
  return dir;
}
