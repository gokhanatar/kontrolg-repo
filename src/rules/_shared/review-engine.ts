import { lineOf } from '../../context.js';
import type { Finding, ProjectContext, Severity } from '../../types.js';
import { DEV_GUARD, REVIEW_RULES, type ReviewRuleDef, type ReviewScope } from './review-rules-data.js';

/**
 * Shared scanner for the review/* rules. It collects the project's source files,
 * the production bundle, i18n files and config files once, then runs a set of
 * rule definitions (see review-rules-data.ts) over them.
 */

const SKIP_NAMES = ['__tests__', '__mocks__', 'e2e', 'Archive', 'archive', 'backup', 'backups'];
const SRC_EXT = /\.(tsx?|jsx?|mjs|vue|svelte|swift|kt|java|dart|m)$/;
const TEST_FILE = /\.(test|spec|stories)\.\w+$|\/tests?\//;
const BUILD_DIRS = ['dist', 'www', 'build', 'ios/App/App/public', 'out'];
const SKIP_TOP = ['dist', 'www', 'build', 'out', 'android/app/build', 'ios/App/App/public', 'scripts', 'tools', 'docs'];
const CAPACITOR_CONFIGS = ['capacitor.config.ts', 'capacitor.config.json', 'capacitor.config.js'];
const CONFIG_NAMES = [
  'package.json', 'vite.config.ts', 'vite.config.js', 'vite.config.mjs', 'webpack.config.js',
  'rollup.config.js', 'next.config.js', 'babel.config.js', '.babelrc', 'app.json',
];
const I18N_PATH = /(^|\/)(i18n|locales?|lang|translations|strings)\/.*\.(json|ya?ml|ts|js)$/i;
const I18N_EXCLUDE = /(^|\/)(dist|www|build)\//;
/** Strings and locale folders sit near the root; deeper matches are usually vendored copies. */
const I18N_MAX_SEGMENTS = 8;
const DEV_GUARD_RE = new RegExp(DEV_GUARD);
const MAX_LINE = 2000;

export interface Hit {
  file: string;
  line: number;
  snippet: string;
  /** The line only runs in a development build. */
  guarded: boolean;
  scope: ReviewScope;
}

export interface Sources {
  src: SourceTextFile[];
  build: SourceTextFile[];
  i18n: SourceTextFile[];
  config: SourceTextFile[];
  buildDirs: string[];
}

type SourceTextFile = { path: string; text: string };

const cache = new WeakMap<ProjectContext, Sources>();

/** Directories (depth 1-4) that hold their own Capacitor config: separate apps nested in this repository. */
function nestedAppRoots(ctx: ProjectContext): string[] {
  const dirs = new Set<string>();
  for (const f of ctx.files(['.'], /^capacitor\.config\.(ts|json|js)$/, { skip: SKIP_NAMES })) {
    const parts = f.path.split('/');
    if (parts.length >= 2 && parts.length <= 5) dirs.add(parts.slice(0, -1).join('/'));
  }
  return [...dirs];
}

export function collectSources(ctx: ProjectContext): Sources {
  const hit = cache.get(ctx);
  if (hit) return hit;

  const nested = nestedAppRoots(ctx);
  const src = ctx.files(['.'], SRC_EXT, { skip: SKIP_NAMES }).filter((f) => {
    const rel = f.path;
    if (SKIP_TOP.some((d) => rel === d || rel.startsWith(`${d}/`))) return false;
    if (nested.some((d) => rel.startsWith(`${d}/`))) return false;
    if (/^(android|ios)\//.test(rel) && !/\.(swift|kt|java|m)$/.test(rel)) return false;
    return !TEST_FILE.test(rel) && !/\.(config|d)\.\w+$/.test(rel);
  });

  const buildDirs = BUILD_DIRS.filter((d) => ctx.exists(d));
  const build = ctx.files(buildDirs, /\.m?js$/, { skip: SKIP_NAMES }).filter((f) => !/\.map$/.test(f.path));

  const i18n = ctx.files(['.'], /\.(json|ya?ml|ts|js)$/, { skip: SKIP_NAMES })
    .filter((f) => I18N_PATH.test(f.path) && !I18N_EXCLUDE.test(f.path) && f.path.split('/').length <= I18N_MAX_SEGMENTS);

  const config = CONFIG_NAMES.filter((n) => ctx.exists(n)).map((n) => ({ path: n, text: ctx.read(n) }));

  const sources = { src, build, i18n, config, buildDirs };
  cache.set(ctx, sources);
  return sources;
}

/** True when the project builds a web bundle (build script or Capacitor config) so a production bundle is expected. */
export function expectsBundle(ctx: ProjectContext): boolean {
  const pkg = ctx.readJson<{ scripts?: { build?: string } }>('package.json');
  return Boolean(pkg?.scripts?.build) || CAPACITOR_CONFIGS.some((n) => ctx.exists(n));
}

/** Is a line development-only? JS: a dev guard in the previous 6 lines. Swift/ObjC: inside `#if DEBUG … #endif`. */
function guardMap(text: string, file: string): (i: number) => boolean {
  const lines = text.split('\n');
  const native = /\.(swift|m)$/.test(file);
  const inDebug: boolean[] = [];
  let depth = 0;
  for (const l of lines) {
    if (native) {
      if (/^\s*#if\s+DEBUG\b/.test(l)) depth++;
      else if (/^\s*#endif\b/.test(l) && depth) depth--;
    }
    inDebug.push(depth > 0);
  }
  if (native) return (i) => inDebug[i] === true;
  return (i) => DEV_GUARD_RE.test(lines.slice(Math.max(0, i - 6), i + 1).join('\n'));
}

interface ScanOpts {
  guard?: boolean;
  requireInFile?: RegExp | null;
  unlessInFile?: RegExp | null;
}

export function scanFiles(files: SourceTextFile[], re: RegExp, scope: ReviewScope, opts: ScanOpts = {}): Hit[] {
  const hits: Hit[] = [];
  const { guard = false, requireInFile = null, unlessInFile = null } = opts;
  for (const f of files) {
    const t = f.text;
    if (!t || !re.test(t)) continue;
    if (requireInFile && !requireInFile.test(t)) continue;
    if (unlessInFile && unlessInFile.test(t)) continue;
    const lines = t.split('\n');
    const g = guard ? guardMap(t, f.path) : null;
    const rx = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    lines.forEach((l, i) => {
      rx.lastIndex = 0;
      if (l.length > MAX_LINE) {
        if (rx.test(l)) hits.push({ file: f.path, line: i + 1, snippet: (l.match(re) ?? [''])[0]!.slice(0, 120), guarded: g ? g(i) : false, scope });
        rx.lastIndex = 0;
        return;
      }
      if (rx.test(l)) hits.push({ file: f.path, line: i + 1, snippet: l.trim().slice(0, 140), guarded: g ? g(i) : false, scope });
      rx.lastIndex = 0;
    });
  }
  return hits;
}

/** `server: { url: … }` in the Capacitor config. A literal URL is a hit; one read from an env variable is treated as guarded. */
function capacitorHits(ctx: ProjectContext): Hit[] {
  const hits: Hit[] = [];
  for (const n of CAPACITOR_CONFIGS) {
    const t = ctx.read(n);
    if (!t) continue;
    const m = t.match(/["']?server["']?\s*:\s*\{([\s\S]*?)\}/);
    if (!m) continue;
    const startLine = lineOf(t, m.index ?? 0);
    m[1]!.split('\n').forEach((l, i) => {
      const u = l.match(/["']?url["']?\s*:\s*(.+?),?\s*$/);
      if (!u || !/https?:\/\//.test(u[1]!)) return;
      const literal = /^["'`]https?:\/\//.test(u[1]!.trim());
      hits.push({
        file: n,
        line: startLine + i,
        snippet: l.trim().slice(0, 140),
        guarded: !literal && /process\.env|import\.meta\.env/.test(u[1]!),
        scope: 'config',
      });
    });
  }
  return hits;
}

/** The bundle file with the most `_0x…` identifiers (the signature of common JS obfuscators). */
function obfuscationScore(files: SourceTextFile[]): { file: string | null; n: number } {
  let worst: { file: string | null; n: number } = { file: null, n: 0 };
  for (const f of files) {
    const n = (f.text.match(/_0x[a-f0-9]{4,6}\b/g) ?? []).length;
    if (n > worst.n) worst = { file: f.path, n };
  }
  return worst;
}

/** All hits of one rule definition across its scopes. */
export function ruleHits(ctx: ProjectContext, r: Pick<ReviewRuleDef, 'scope' | 'pattern' | 'requireInFile' | 'unlessInFile'>): Hit[] {
  const s = collectSources(ctx);
  const re = r.pattern ? new RegExp(r.pattern, 'i') : null;
  const requireInFile = r.requireInFile ? new RegExp(r.requireInFile, 'i') : null;
  const unlessInFile = r.unlessInFile ? new RegExp(r.unlessInFile, 'i') : null;
  const hits: Hit[] = [];
  for (const sc of r.scope) {
    if (sc === 'src' && re) hits.push(...scanFiles(s.src, re, 'src', { guard: true, requireInFile, unlessInFile }));
    if (sc === 'build' && re) hits.push(...scanFiles(s.build, re, 'build', { requireInFile, unlessInFile }));
    if (sc === 'config' && re) hits.push(...scanFiles(s.config, re, 'config', { requireInFile, unlessInFile }));
    if (sc === 'i18n' && re) hits.push(...scanFiles(s.i18n, re, 'i18n'));
    if (sc === 'capacitor') hits.push(...capacitorHits(ctx));
    if (sc === 'build-meta') {
      const o = obfuscationScore(s.build);
      if (o.n > 150 && o.file) hits.push({ file: o.file, line: 0, snippet: `${o.n} identifiers shaped like _0x…`, guarded: false, scope: 'build' });
    }
  }
  return hits;
}

const SEVERITY: Record<ReviewRuleDef['class'], Severity> = { BLOCK: 'error', CONFIRM: 'warning' };

/**
 * Runs the selected rule definitions and returns findings. A hit on a development-only
 * line is ignored, except in the production bundle where no guard can exist.
 */
export function runReviewRules(ctx: ProjectContext, ruleId: string, ids: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const def of REVIEW_RULES.filter((r) => ids.includes(r.id))) {
    for (const h of ruleHits(ctx, def)) {
      if (h.guarded && h.scope !== 'build') continue;
      findings.push({
        ruleId,
        severity: SEVERITY[def.class],
        file: h.file,
        ...(h.line > 0 ? { line: h.line } : {}),
        evidence: h.snippet,
        message: `${def.id} (${def.guideline}): ${def.title}`,
        fix: def.fix,
      });
    }
  }
  return findings;
}

/** A rule is relevant when there is app source or a production bundle to read. */
export function hasReviewSources(ctx: ProjectContext): boolean | string {
  const s = collectSources(ctx);
  return s.src.length + s.build.length > 0 || 'no application source or production bundle found';
}

/** Note for rules that read the production bundle when none exists. */
export function bundleNotes(ctx: ProjectContext): string[] {
  const s = collectSources(ctx);
  const notes = [`${s.src.length} source file(s), ${s.build.length} bundle file(s), ${s.i18n.length} i18n file(s) scanned`];
  if (expectsBundle(ctx) && !s.build.length) {
    notes.push('no production bundle (dist/, www/, build/): could not verify that development-only code stays out of the shipped build; build the app and scan again');
  }
  return notes;
}
