import fs from 'node:fs';
import path from 'node:path';
import type { Platform, ProjectContext, SourceFile, TestRunResult } from './types.js';

/** Directories no rule ever wants to read: vendored, generated or VCS state. */
export const ALWAYS_SKIP = new Set([
  'node_modules', '.git', 'Pods', 'DerivedData', '.build', 'build', 'coverage',
  '.gradle', '.next', '.turbo', '.cache', '.verify',
]);

const MAX_DEPTH = 14;
const MAX_FILE_BYTES = 2_000_000;

export interface ContextOptions {
  platforms?: Platform[];
  runTests?: (root: string, files: string[]) => TestRunResult;
}

export function detectPlatforms(root: string): Set<Platform> {
  const found = new Set<Platform>();
  const has = (p: string) => fs.existsSync(path.join(root, p));
  if (has('ios') || has('Package.swift') || fs.readdirSync(root).some((n) => n.endsWith('.xcodeproj'))) found.add('ios');
  if (has('android') || has('build.gradle') || has('build.gradle.kts')) found.add('android');
  return found;
}

export function createContext(rootArg: string, opts: ContextOptions = {}): ProjectContext {
  const root = path.resolve(rootArg);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`not a directory: ${root}`);
  }
  const realRoot = fs.realpathSync(root);
  const cache = new Map<string, string>();
  /** Resolves symlinks and refuses anything that lands outside the project root. */
  const inside = (p: string): boolean => {
    try {
      const real = fs.realpathSync(p);
      return real === realRoot || real.startsWith(realRoot + path.sep);
    } catch { return false; }
  };
  const abs = (rel: string) => path.join(root, rel);
  const toRel = (p: string) => path.relative(root, p).split(path.sep).join('/');

  const read = (rel: string): string => {
    const hit = cache.get(rel);
    if (hit !== undefined) return hit;
    let text = '';
    try {
      const p = abs(rel);
      const st = fs.statSync(p);
      if (st.isFile() && st.size <= MAX_FILE_BYTES && inside(p)) text = fs.readFileSync(p, 'utf8');
    } catch { /* missing or unreadable: '' */ }
    cache.set(rel, text);
    return text;
  };

  const readJson = <T,>(rel: string): T | undefined => {
    const text = read(rel);
    if (!text) return undefined;
    try { return JSON.parse(text) as T; } catch { return undefined; }
  };

  const pkg = readJson<{ dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>('package.json') ?? {};
  const deps = Object.freeze({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) });
  const depNames = Object.keys(deps);

  const walk = (dir: string, pattern: RegExp, skip: Set<string>, out: string[], depth: number): void => {
    if (depth > MAX_DEPTH) return;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (skip.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith('.')) walk(p, pattern, skip, out, depth + 1);
      } else if (e.isFile() && pattern.test(e.name)) {
        // Dirent does not follow symlinks: linked files and directories are never walked.
        out.push(p);
      }
    }
  };

  const files = (roots: string[], pattern: RegExp, o: { skip?: string[] } = {}): SourceFile[] => {
    const skip = new Set([...ALWAYS_SKIP, ...(o.skip ?? [])]);
    const out: string[] = [];
    for (const r of roots) {
      const p = abs(r);
      if (!fs.existsSync(p) || !inside(p)) continue;
      if (fs.statSync(p).isDirectory()) walk(p, pattern, skip, out, 0);
      else out.push(p);
    }
    return [...new Set(out)].sort().map((p) => {
      const rel = toRel(p);
      return { path: rel, text: read(rel) };
    });
  };

  const platforms = new Set<Platform>(opts.platforms?.length ? opts.platforms : detectPlatforms(root));

  return {
    root,
    platforms,
    deps,
    hasDep: (re) => depNames.some((d) => re.test(d)),
    exists: (rel) => fs.existsSync(abs(rel)),
    read,
    readJson,
    files,
    runTests: opts.runTests ? (f) => opts.runTests!(root, f) : undefined,
  };
}

/** 1-based line number of a character offset. */
export function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/** Trim a matched snippet to one readable line. */
export function snippet(s: string, max = 120): string {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

/** The full source line containing a character offset, trimmed — better evidence than a partial match. */
export function lineAt(text: string, index: number, max = 140): string {
  const start = text.lastIndexOf('\n', index - 1) + 1;
  const end = text.indexOf('\n', index);
  return snippet(text.slice(start, end === -1 ? undefined : end), max);
}
