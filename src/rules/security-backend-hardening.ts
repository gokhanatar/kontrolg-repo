import path from 'node:path';
import { lineAt, lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule, Severity, SourceFile } from '../types.js';

/**
 * Hardening checks for a Firebase backend (firebase.json at the project root):
 * open security rules, uncapped Cloud Functions, missing App Check, unprotected
 * official names, missing rate limits and untested rules.
 */

const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|dart|swift|kt|java)$/;
const SKIP_DIRS = [
  'node_modules', 'lib', 'dist', 'build', 'www', 'Pods', 'DerivedData', '.git', '.firebase',
  'coverage', 'public', 'android', 'ios',
];
const CLIENT_ROOTS = ['src', 'app', 'lib', 'components', 'pages'];
const MAX_CODE_CHARS = 600_000;

// An open WRITE or a test-mode date fails. Public READ (shared images, for example) can be intended, so it is only counted.
const OPEN_RULE = /allow\s+[\w\s,]*\b(write|create|update|delete)\b[\w\s,]*:\s*if\s+true\s*;|request\.time\s*<\s*timestamp\.date\(/;
const PUBLIC_READ = /allow\s+(read|get|list)\s*:\s*if\s+true\s*;/g;

interface FirebaseJson {
  firestore?: unknown;
  storage?: unknown;
  functions?: unknown;
}
type Section = { rules?: string; source?: string } | undefined;
const first = (v: unknown): Section => (Array.isArray(v) ? (v[0] as Section) : (v as Section));

const codeFiles = (ctx: ProjectContext, roots: string[]): SourceFile[] =>
  ctx.files(roots, CODE_EXT, { skip: SKIP_DIRS }).filter((f) => f.text.length < MAX_CODE_CHARS);
const grepAll = (files: SourceFile[], re: RegExp) => files.filter((f) => re.test(f.text));

/** The app name as set in the Capacitor config, lower-cased and stripped; falls back to the folder name. */
function appName(ctx: ProjectContext): string {
  const cap = ctx.read('capacitor.config.ts') + ctx.read('capacitor.config.json');
  const raw = cap.match(/appName['"]?\s*:\s*['"]([^'"]+)/)?.[1] ?? path.basename(ctx.root);
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const securityBackendHardening: Rule = {
  id: 'security/backend-hardening',
  title: 'Firebase backend is hardened against abuse',
  category: 'security',
  severity: 'error',
  references: ['OWASP A01:2021 Broken Access Control', 'OWASP API4:2023 Unrestricted Resource Consumption'],
  rationale:
    'A Firebase backend is reachable by anyone with the app. Open security rules let strangers read or overwrite data, an uncapped ' +
    'Cloud Functions fleet turns a traffic spike or a malicious loop into a large bill, and without App Check, rate limits or ' +
    'reserved names the API can be scripted or used to impersonate official accounts.',

  applies(ctx) {
    return ctx.readJson<FirebaseJson>('firebase.json') ? true : 'no firebase.json (no Firebase backend)';
  },

  check(ctx) {
    const fb = ctx.readJson<FirebaseJson>('firebase.json') ?? {};
    const findings: Finding[] = [];
    const notes: string[] = [];
    const add = (code: string, severity: Severity, message: string, fix: string, extra: Partial<Finding> = {}) =>
      findings.push({ ruleId: this.id, severity, message: `${code} ${message}`, fix, ...extra });

    const fsPath = first(fb.firestore)?.rules || 'firestore.rules';
    const fsRules = ctx.read(fsPath);
    const stPath = first(fb.storage)?.rules;
    const fnRoot = first(fb.functions)?.source || 'functions';
    const fnSrc = ctx.exists(`${fnRoot}/src`) ? `${fnRoot}/src` : fnRoot;
    const client = codeFiles(ctx, CLIENT_ROOTS.filter((d) => ctx.exists(d)));
    const fnFiles = ctx.exists(fnRoot) ? codeFiles(ctx, [fnSrc]) : [];
    const pkg = ctx.read('package.json') + ctx.read('tests/package.json');

    const checkRules = (code: string, label: string, rulesPath: string, text: string, fix: string) => {
      const open = OPEN_RULE.exec(text);
      if (!text) {
        add(code, 'error', `${label}: ${rulesPath} is missing, so the backend has no access rules`, fix, { file: rulesPath });
      } else if (open) {
        add(code, 'error', `${label}: open write access or a test-mode expiry date`, fix, {
          file: rulesPath, line: lineOf(text, open.index), evidence: lineAt(text, open.index),
        });
      } else {
        const n = (text.match(PUBLIC_READ) ?? []).length;
        if (n) notes.push(`${code} ${rulesPath}: ${n} public read rule(s): confirm that is intended`);
      }
    };

    // B1 / B2: security rules must exist and must not be open.
    if (fb.firestore) {
      checkRules('B1', 'Firestore rules', fsPath, fsRules,
        'Write per-collection rules with ownership and field validation; remove `if true` on writes and any test-mode date.');
    }
    if (stPath) {
      checkRules('B2', 'Storage rules', stPath, ctx.read(stPath),
        'Allow uploads only for the owner, with a size limit (for example under 5 MB) and a contentType limit (image/*).');
    }

    // B3: Cloud Functions instance cap.
    if (fnFiles.length) {
      const global = grepAll(fnFiles, /setGlobalOptions\(\s*\{[^}]*maxInstances/s).length > 0;
      const defs = fnFiles.reduce((n, f) => n + (f.text.match(/\bon(Call|Request|Document\w+|Schedule|MessagePublished|Object\w+)\s*\(/g) ?? []).length, 0);
      const capped = fnFiles.reduce((n, f) => n + (f.text.match(/maxInstances\s*:/g) ?? []).length, 0);
      if (!(global || (defs > 0 && capped >= defs))) {
        add('B3', 'error', `Cloud Functions have no instance cap (${defs} function(s), ${capped} maxInstances)`,
          'Call setGlobalOptions({ maxInstances: 20 }) in a module that index.ts imports first, or set maxInstances on every function; then redeploy.',
          { file: 'firebase.json' });
      }
    }

    // B4: App Check initialised in the client.
    if (!grepAll(client, /initializeAppCheck|@capacitor-firebase\/app-check|FirebaseAppCheck|@react-native-firebase\/app-check|firebase_app_check/).length) {
      add('B4', 'warning', 'App Check is not initialised in the client',
        'Initialise App Check (iOS: App Attest; web: a custom or reCAPTCHA provider) in monitoring mode. Enforce it only after old app versions have faded out, or they stop working.',
        { file: 'firebase.json' });
    }

    // B5: official-name protection in the rules when users choose a name.
    if (/\b(alias|currentAlias|username|userName|displayName|nickname|nickName)\b/.test(fsRules)) {
      const name = appName(ctx);
      const reserved = /reserved|banned|forbidden|blocked|yasak|interdit|verboten|prohibido/i.test(fsRules)
        || (name.length > 2 && new RegExp(`matches\\([^)]*${name.slice(0, 3)}`, 'i').test(fsRules));
      if (!reserved) {
        add('B5', 'error', `a user-name field exists but the rules do not block "${name}", admin or support as names`,
          'Add a reserved-name check to the rules (app name including look-alike spellings, admin, moderator, official, support, staff) for every field a user can set a public name in, and repeat the same pattern in the client.',
          { file: fsPath });
      }
    }

    // B6: rate limiting.
    const rate = grepAll([...fnFiles, ...client], /rateLimit|rate_limit|RateLimit|throttle|queryBudget|recentWrite/i).length > 0
      || /rateLimit|recentWrite|lastWriteAt/i.test(fsRules);
    if (!rate) {
      add('B6', 'warning', 'no sign of write or request rate limiting in the rules, functions or client',
        'Add a per-user limit per minute on write triggers (delete the excess) and a per-user counter in callable functions.',
        { file: 'firebase.json' });
    }

    // B7: tests for the rules.
    if (!/@firebase\/rules-unit-testing/.test(pkg)) {
      add('B7', 'warning', 'no security-rules tests (@firebase/rules-unit-testing)',
        'Add rules tests that run in the emulator: allowed cases plus denied ones (another user\'s document, a reserved name, a privileged field).',
        { file: 'firebase.json' });
    }

    notes.push('B8 (budget alert) is not checked: it cannot be read from the project. Set a billing budget alert in the cloud console.');
    return { findings, notes };
  },
};
