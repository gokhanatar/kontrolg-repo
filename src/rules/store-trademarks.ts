import { lineOf } from '../context.js';
import type { Finding, ProjectContext, Rule } from '../types.js';
import { buildRules, normalize, scanText, type BlockEntry, type Hit, type HitKind, type MatcherRule } from './_shared/trademark-engine.js';

/**
 * Third-party marks, lookalike names, other-platform names and misused Apple
 * product names in the text an app ships: the display name, the in-app locale
 * files and the store metadata kept in the repository.
 */

type Store = 'ios' | 'play';

interface Target {
  file: string;
  /** 1-based; set when the text sits on a known line. */
  line?: number;
  field: string;
  text: string;
  lang?: string;
  /** Which rule set applies. `reference` = only the reference-app names. */
  set: 'identity' | Store | 'reference';
}

const KIND_TEXT: Record<HitKind, string> = {
  trademark: 'third-party trademark',
  lookalike: 'lookalike of a known mark',
  platform: 'other platform named',
  reference: 'reference app named',
  apple: 'Apple product name',
};

const KIND_FIX: Record<HitKind, string> = {
  trademark: 'Remove the name. If you own or license the mark, add it to trademarks.allow in .kontrolg.json.',
  lookalike: 'Rename so the text does not echo the known mark.',
  platform: 'Remove the other platform or store name from this text.',
  reference: 'Remove the name. The app must not name the app it was modelled on.',
  apple: 'Remove the Apple name from name, subtitle and keywords; elsewhere use "for iPhone" with the exact spelling.',
};

// ---- metadata layout (fastlane/metadata or metadata) -------------------------------------------
const META_ROOTS = ['fastlane/metadata', 'metadata'];
const NOT_LISTING = new Set(['review_information', 'trade_representative_contact_information']);
// Listing fields; the same names are used for both stores (strict ones: name, title, subtitle, keywords).
const LISTING_FIELDS = new Set(['name', 'title', 'subtitle', 'keywords', 'promotional_text', 'description', 'full_description', 'short_description', 'release_notes']);

// ---- app identity -----------------------------------------------------------------------------
const CONFIG_FILES = ['capacitor.config.json', 'capacitor.config.ts', 'capacitor.config.js', 'app.json', 'package.json'];
const ID_KEYS = ['appName', 'appId', 'displayName', 'name', 'productName', 'bundleIdentifier', 'package'];
// A bundle id or package name is not shown to users, so Apple product names are not checked in it.
const ID_KEY = /bundle_?id|bundleIdentifier|appId|package|^name$/i;
const I18N_FILE = /(^|\/)(i18n|locales?|lang|translations)\/.*\.json$/i;

function readOptions(ctx: ProjectContext): { allow: string[]; block: BlockEntry[] } {
  const cfg = ctx.readJson<{ trademarks?: { allow?: unknown; block?: unknown } }>('.kontrolg.json')?.trademarks;
  const allow = Array.isArray(cfg?.allow) ? cfg.allow.map(String) : [];
  const block = Array.isArray(cfg?.block)
    ? (cfg.block as unknown[]).filter((b): b is BlockEntry => typeof b === 'string' || (typeof b === 'object' && b !== null && typeof (b as { name?: unknown }).name === 'string'))
    : [];
  return { allow, block };
}

function strings(node: unknown, pre: string, cb: (key: string, value: string) => void): void {
  if (typeof node === 'string') cb(pre, node);
  else if (Array.isArray(node)) node.forEach((x, i) => strings(x, `${pre}[${i}]`, cb));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) strings(v, pre ? `${pre}.${k}` : k, cb);
}

function identityTargets(ctx: ProjectContext): Target[] {
  const out: Target[] = [];
  for (const file of CONFIG_FILES.filter((f) => ctx.exists(f))) {
    const text = ctx.read(file);
    for (const k of ID_KEYS) {
      for (const m of text.matchAll(new RegExp(`["']?${k}["']?\\s*[:=]\\s*["']([^"']+)["']`, 'g'))) {
        out.push({ file, line: lineOf(text, m.index ?? 0), field: k, text: m[1]!, set: 'identity' });
      }
    }
  }
  for (const f of ctx.files(['ios'], /^Info\.plist$/)) {
    for (const k of ['CFBundleDisplayName', 'CFBundleName']) {
      const m = f.text.match(new RegExp(`<key>${k}</key>\\s*<string>([^<]+)</string>`));
      if (m) out.push({ file: f.path, line: lineOf(f.text, m.index ?? 0), field: k, text: m[1]!, set: 'identity' });
    }
  }
  for (const f of ctx.files(['android'], /^strings\.xml$/).filter((x) => /res\/values[^/]*\/strings\.xml$/.test(x.path))) {
    for (const m of f.text.matchAll(/<string name="([^"]+)"[^>]*>([^<]*)<\/string>/g)) {
      const field = m[1]!;
      // The app name is shown like a store name; every other string is in-app text (reference check only).
      out.push({ file: f.path, line: lineOf(f.text, m.index ?? 0), field, text: m[2]!, set: /^(app_name|title_activity_main)$/.test(field) ? 'identity' : 'reference' });
    }
  }
  return out;
}

function localeTargets(ctx: ProjectContext): Target[] {
  const out: Target[] = [];
  for (const f of ctx.files(['.'], /\.json$/, { skip: ['dist'] }).filter((x) => I18N_FILE.test(x.path))) {
    let json: unknown;
    try { json = JSON.parse(f.text); } catch { continue; }
    strings(json, '', (key, value) => {
      const at = f.text.indexOf(JSON.stringify(value).slice(1, -1));
      out.push({ file: f.path, line: at >= 0 ? lineOf(f.text, at) : undefined, field: key, text: value, set: 'reference' });
    });
  }
  return out;
}

/** fastlane layout: <root>/<locale>/<field>.txt for the App Store, <root>/android/<locale>/... for Google Play. */
function metadataTargets(ctx: ProjectContext): Target[] {
  const out: Target[] = [];
  for (const root of META_ROOTS) {
    for (const f of ctx.files([root], /\.txt$/)) {
      const parts = f.path.slice(root.length + 1).split('/');
      const play = parts[0] === 'android';
      const rest = play ? parts.slice(1) : parts;
      const [lang, ...tail] = rest;
      if (!lang || !tail.length || NOT_LISTING.has(lang)) continue;
      const stem = tail[tail.length - 1]!.replace(/\.txt$/, '');
      const field = tail[0] === 'changelogs' ? 'release_notes' : stem;
      if (!LISTING_FIELDS.has(field)) continue;
      f.text.split('\n').forEach((line, i) => {
        if (line.trim()) out.push({ file: f.path, line: i + 1, field, text: line, lang, set: play ? 'play' : 'ios' });
      });
    }
  }
  return out;
}

export const storeTrademarks: Rule = {
  id: 'store/trademarks',
  title: 'No third-party marks, lookalike names or wrong Apple names in shipped text',
  category: 'store-review',
  severity: 'error',
  references: ['App Store 2.3.7 (metadata)', 'App Store 4.1 (Copycats)', 'App Store 5.2.1 (Proprietary Rights)', 'App Store 5.2.5 (Apple products)', 'App Store 2.3.10 (other platforms)', 'Google Play Metadata and Intellectual Property policies'],
  rationale:
    'A third-party mark, a name that imitates one, or a mention of another platform in the app name or store text is rejected on review and can be taken down after a rights-holder complaint. ' +
    'Apple product names are not allowed in the name, subtitle or keywords and must be spelled exactly elsewhere. ' +
    'Matching ignores case, accents, separators and digit tricks such as "t3tr1s", and covers non-Latin spellings.',

  applies(ctx) {
    const any = identityTargets(ctx).length > 0 || metadataTargets(ctx).length > 0;
    return any || 'no app name, locale files or store metadata found';
  },

  check(ctx) {
    const { allow, block } = readOptions(ctx);
    const sets: Record<Target['set'], MatcherRule[]> = {
      // The app name is shown like a store name, so it gets the App Store rules without the platform check.
      identity: buildRules({ store: 'ios', allow, block }).filter((r) => r.kind !== 'platform'),
      ios: buildRules({ store: 'ios', allow, block }),
      play: buildRules({ store: 'play', allow, block }),
      reference: buildRules({ allow, block, only: 'reference' }),
    };
    const targets = [...identityTargets(ctx), ...(block.length ? localeTargets(ctx) : []), ...metadataTargets(ctx)];
    const findings: Finding[] = [];
    const seen = new Set<string>();
    for (const t of targets) {
      const rules = sets[t.set];
      if (!rules.length) continue;
      const hits: Hit[] = scanText(t.text, rules, { field: t.set === 'identity' ? (ID_KEY.test(t.field) ? 'id' : 'name') : t.field, lang: t.lang });
      for (const h of hits) {
        const key = `${t.file}|${h.kind}|${h.label}|${normalize(h.match)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({
          ruleId: this.id,
          severity: this.severity,
          file: t.file,
          line: t.line,
          message: `${t.field}: "${h.match}" is flagged as ${KIND_TEXT[h.kind]}: ${h.label}`,
          evidence: t.text.trim().slice(0, 140),
          fix: KIND_FIX[h.kind],
        });
      }
    }
    const notes = [`${targets.length} text(s) checked`];
    if (!block.length) notes.push('in-app locale text is only checked against trademarks.block in .kontrolg.json (none set)');
    return { findings, notes };
  },
};
