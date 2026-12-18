/**
 * Core contracts shared by the engine, the rules and the reporters.
 *
 * A rule is a pure function of the project on disk: it reads files through the
 * ProjectContext and returns findings. Rules never touch the network and never
 * write to the project. Anything with a side effect (running the project's own
 * tests, for example) goes through an injectable hook on the context so the
 * engine — and the test suite — decides whether it happens.
 */

export type Severity = 'error' | 'warning' | 'note';

export type Category =
  | 'store-review'
  | 'payments'
  | 'security'
  | 'layout'
  | 'i18n'
  | 'platform'
  | 'release';

export type Platform = 'ios' | 'android';

export interface Finding {
  ruleId: string;
  severity: Severity;
  message: string;
  /** Path relative to the project root, forward slashes. */
  file?: string;
  line?: number;
  /** The matched source text, trimmed — what a reviewer greps for. */
  evidence?: string;
  /** One concrete next step. Not a lecture. */
  fix?: string;
}

/** What a rule returns: its findings, plus notes on what it could not check. */
export interface RuleResult {
  findings: Finding[];
  /** Human-readable notes: skipped sub-checks, assumptions. Shown in verbose output. */
  notes?: string[];
}

export interface RuleMeta {
  /** Stable id, `area/name`. Used in config, suppressions, SARIF. */
  id: string;
  title: string;
  category: Category;
  /** Default severity of this rule's findings. A finding may override it. */
  severity: Severity;
  /** Policy or guideline references, e.g. "App Store 3.1.1". */
  references?: string[];
  /** One paragraph: what goes wrong in production if this fires. */
  rationale: string;
}

export interface Rule extends RuleMeta {
  /**
   * Return true when the rule is relevant to this project, or a string explaining
   * why it was skipped. A skipped rule is reported as skipped, never as passed.
   */
  applies(ctx: ProjectContext): boolean | string;
  check(ctx: ProjectContext): RuleResult | Promise<RuleResult>;
}

export interface SourceFile {
  /** Relative, forward-slash path. */
  path: string;
  text: string;
}

export interface TestRunResult {
  ok: boolean;
  summary: string;
}

export interface ProjectContext {
  readonly root: string;
  readonly platforms: ReadonlySet<Platform>;
  /** Merged dependencies + devDependencies from package.json (empty for native-only projects). */
  readonly deps: Readonly<Record<string, string>>;
  /** True when a dependency name matches the pattern. */
  hasDep(pattern: RegExp): boolean;
  exists(relPath: string): boolean;
  /** File text, or '' when missing/unreadable. Cached. */
  read(relPath: string): string;
  readJson<T = unknown>(relPath: string): T | undefined;
  /**
   * Files under the given relative roots whose name matches `pattern`.
   * Vendor, build and VCS directories are always skipped.
   */
  files(roots: string[], pattern: RegExp, opts?: { skip?: string[] }): SourceFile[];
  /**
   * Runs the project's own tests for the given files. Injected by the caller;
   * undefined unless the user opted in with --run-tests.
   */
  runTests?: (files: string[]) => TestRunResult;
}

/** Report produced by one engine run. Reporters only ever see this. */
export interface ScanReport {
  root: string;
  tool: { name: string; version: string };
  startedAt: string;
  durationMs: number;
  results: Array<{
    rule: RuleMeta;
    status: 'pass' | 'fail' | 'skipped' | 'error';
    skippedReason?: string;
    error?: string;
    findings: Finding[];
    suppressed: Array<Finding & { reason: string }>;
    notes: string[];
  }>;
}
