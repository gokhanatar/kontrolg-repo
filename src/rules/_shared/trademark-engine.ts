/**
 * Matching engine for store/trademarks. Pure functions over text: no file access.
 *
 * One text is compared in three forms: normalised, with digit/symbol
 * substitutions undone, and with all separators removed. A rule matches when
 * any form matches. Scripts (non-Latin spellings) match the raw lower-cased text.
 */
import { APPLE_TERMS, MARKS, PLATFORM, SIMILAR } from './trademark-data.js';

export type HitKind = 'trademark' | 'lookalike' | 'platform' | 'reference' | 'apple';

export interface Hit {
  kind: HitKind;
  label: string;
  match: string;
}

/** A name the project must never mention, set in `.kontrolg.json` under `trademarks.block`. */
export type BlockEntry = string | { name: string; aliases?: string[]; scripts?: string[] };

export interface MatchRule {
  kind: Exclude<HitKind, 'apple'>;
  label: string;
  re: RegExp;
  scripts?: string[];
  except?: RegExp[];
  collapsed?: string[];
}

export interface AppleMatcher {
  name: string;
  re: RegExp;
  /** Mixed-case names (iPhone, macOS) must be spelled exactly. */
  camel: boolean;
}

export type MatcherRule = MatchRule | { kind: 'apple'; apple: AppleMatcher[] };

export interface RuleOptions {
  store?: 'ios' | 'play' | 'none';
  allow?: string[];
  block?: BlockEntry[];
  /** Only the reference-app rules (used for in-app text). */
  only?: 'reference';
}

export interface ScanOptions {
  /** Field the text came from. `id` disables the Apple-name check (bundle ids are not shown). */
  field?: string | null;
  lang?: string | null;
}

export function normalize(s: unknown): string {
  return String(s ?? '').replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`´]/g, "'");
}

// Digits and symbols are only resolved next to a letter ("t3tr1s" -> "tetris"; "10 levels" is untouched).
const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '!': 'i', '@': 'a', $: 's' };
export function deleet(s: string): string {
  return s.replace(/(?<=[a-z])[013457!@$]|[013457!@$](?=[a-z])/g, (c) => LEET[c] ?? c);
}

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namePattern = (name: string) => normalize(name).split(/[\s\-_.]+/).filter(Boolean).map(esc).join('[\\s\\-_.]*');

function appleMatchers(names: string[]): AppleMatcher[] {
  // Longest name first: "iPad Pro" is consumed before the "iPad" inside it can match.
  return [...names].sort((a, b) => b.length - a.length).map((name) => ({
    name,
    re: new RegExp(`(?<![\\p{L}\\p{N}])(${name.split(/\s+/).map(esc).join('\\s+')})(e?s|['’]s)?(?![\\p{L}\\p{N}])`, 'giu'),
    camel: /[a-z][A-Z]|^[a-z]/.test(name),
  }));
}

/** Builds the rule list for one store. `allow` removes marks the project owns or licenses. */
export function buildRules({ store = 'ios', allow = [], block = [], only }: RuleOptions = {}): MatcherRule[] {
  const allowSet = new Set(allow.map((a) => normalize(a)));
  const out: MatcherRule[] = [];
  for (const b of block) {
    const names = (typeof b === 'string' ? [b] : [b.name, ...(b.aliases ?? [])]).filter(Boolean);
    const pats = names.map((nm) => namePattern(nm)).filter(Boolean);
    if (!pats.length) continue;
    out.push({
      kind: 'reference',
      label: `${names[0]}: a reference app must not be named anywhere`,
      re: new RegExp(`(?<![a-z0-9])(?:${pats.join('|')})(?![a-z0-9])`, 'i'),
      collapsed: names.map((nm) => normalize(nm).replace(/[\s\-_.]+/g, '')).filter((x) => x.length >= 4),
      scripts: (typeof b === 'object' ? b.scripts ?? [] : []).map((x) => x.toLowerCase()),
    });
  }
  if (only === 'reference') return out;
  for (const m of MARKS) {
    if (allowSet.has(normalize(m.name))) continue;
    const pats = [namePattern(m.name), ...(m.patterns ?? [])];
    out.push({
      kind: 'trademark',
      label: `${m.name} (${m.owner})`,
      re: new RegExp(`(?<![a-z0-9])(?:${pats.join('|')})(?![a-z0-9])`, 'i'),
      scripts: (m.scripts ?? []).map((x) => x.toLowerCase()),
    });
  }
  for (const s of SIMILAR) {
    out.push({ kind: 'lookalike', label: s.label, re: new RegExp(s.pattern, 'i'), except: (s.except ?? []).map((e) => new RegExp(e, 'i')) });
  }
  if (store !== 'none') out.push({ kind: 'platform', label: PLATFORM[store].label, re: new RegExp(PLATFORM[store].pattern, 'i') });
  if (store === 'ios') {
    const names = APPLE_TERMS.names.filter((n) => !allowSet.has(normalize(n)));
    if (names.length) out.push({ kind: 'apple', apple: appleMatchers(names) });
  }
  return out;
}

const STRICT = new Set(APPLE_TERMS.strictFields);
const isEnglish = (lang?: string | null) => !lang || lang === '-' || /^en\b/i.test(lang);

function appleHits(raw: string, matchers: AppleMatcher[], { field = null, lang = null }: ScanOptions): Hit[] {
  if (field === 'id') return [];
  const strict = field != null && STRICT.has(String(field).replace(/^.*\./, ''));
  const taken: Array<[number, number]> = [];
  const hits: Hit[] = [];
  for (const m of matchers) {
    m.re.lastIndex = 0;
    for (const x of raw.matchAll(m.re)) {
      const s = x.index ?? 0;
      const e = s + x[0].length;
      if (taken.some(([a, b]) => s < b && e > a)) continue;
      taken.push([s, e]);
      const base = (x[1] ?? '').replace(/\s+/g, ' ');
      const suf = x[2] ?? '';
      if (strict) {
        hits.push({ kind: 'apple', label: `${m.name}: an Apple product name is not allowed in the ${field} field (App Store 5.2.5, 2.3.7); in the description write "for ${m.name}"`, match: x[0] });
        continue;
      }
      const why: string[] = [];
      if (m.camel && base !== m.name) why.push(`spell it "${m.name}"`);
      if (isEnglish(lang) && /^e?s$/.test(suf) && !/s$/i.test(m.name)) why.push('no plural (for example "iPhone models")');
      if (isEnglish(lang) && /^['’]s$/.test(suf)) why.push('no possessive (for example "the iPhone camera")');
      if (why.length) hits.push({ kind: 'apple', label: `${m.name}: Apple name used in the wrong form: ${why.join(', ')} (Apple trademark guidelines)`, match: x[0] });
    }
  }
  return hits;
}

/** One text against a rule list. Returns one hit per matching rule (several for Apple names). */
export function scanText(text: string | null | undefined, rules: MatcherRule[], opts: ScanOptions = {}): Hit[] {
  if (text == null || text === '') return [];
  const raw = String(text);
  const n = normalize(raw);
  const variants = [n, deleet(n), n.replace(/[\s\-_.]+/g, '')];
  const lower = raw.toLowerCase();
  const hits: Hit[] = [];
  let apple: AppleMatcher[] | undefined;
  for (const r of rules) {
    if (r.kind === 'apple') { apple = r.apple; continue; }
    let m: string | null = null;
    for (const [vi, v] of variants.entries()) {
      // The separator-free variant makes suffix rules match anything; skip it for lookalikes.
      if (r.kind === 'lookalike' && vi === 2) continue;
      const x = v.match(r.re);
      if (x && !(r.except ?? []).some((e) => e.test(x[0].trim()))) { m = x[0].trim(); break; }
    }
    if (!m && r.collapsed) m = r.collapsed.find((c) => variants[2]!.includes(c)) ?? null;
    if (!m && r.scripts) m = r.scripts.find((s) => lower.includes(s)) ?? null;
    if (m) hits.push({ kind: r.kind, label: r.label, match: m });
  }
  // A word already reported as a trademark or reference is not reported again as a lookalike.
  const strong = hits.filter((h) => h.kind !== 'lookalike').map((h) => normalize(h.match));
  const out = hits.filter((h) => h.kind !== 'lookalike' || !strong.some((x) => x.includes(normalize(h.match)) || normalize(h.match).includes(x)));
  if (apple) out.push(...appleHits(raw, apple, opts));
  return out;
}
