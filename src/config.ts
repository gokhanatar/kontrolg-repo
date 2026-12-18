import type { Finding, ProjectContext, Severity } from './types.js';

export const CONFIG_FILE = '.kontrolg.json';
export const MIN_REASON_LENGTH = 20;

export interface Suppression {
  rule: string;
  /** Glob over the finding's file path (`*`, `**`). Omit to match every file. */
  path?: string;
  /** Why this finding is acceptable. Required, at least MIN_REASON_LENGTH chars. */
  reason: string;
}

export interface Config {
  rules: Record<string, Severity | 'off'>;
  suppress: Suppression[];
}

export class ConfigError extends Error {}

/**
 * Reads `.kontrolg.json`. A suppression without a real reason is a config error,
 * not a warning: a silent "ignore" is how a check stops meaning anything.
 */
export function loadConfig(ctx: ProjectContext): Config {
  if (!ctx.exists(CONFIG_FILE)) return { rules: {}, suppress: [] };
  const raw = ctx.readJson<Partial<Config>>(CONFIG_FILE);
  if (!raw || typeof raw !== 'object') throw new ConfigError(`${CONFIG_FILE} is not valid JSON`);
  const rules = raw.rules ?? {};
  for (const [id, level] of Object.entries(rules)) {
    if (!['error', 'warning', 'note', 'off'].includes(level)) {
      throw new ConfigError(`${CONFIG_FILE}: rules["${id}"] must be error | warning | note | off`);
    }
  }
  const suppress = raw.suppress ?? [];
  suppress.forEach((s, i) => {
    if (!s || typeof s.rule !== 'string') throw new ConfigError(`${CONFIG_FILE}: suppress[${i}].rule is required`);
    if (typeof s.reason !== 'string' || s.reason.trim().length < MIN_REASON_LENGTH) {
      throw new ConfigError(
        `${CONFIG_FILE}: suppress[${i}] (${s.rule}) needs a reason of at least ${MIN_REASON_LENGTH} characters — say why this is safe`,
      );
    }
  });
  return { rules, suppress };
}

export function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === '*') {
      if (glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
      else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function findSuppression(cfg: Config, f: Finding): Suppression | undefined {
  return cfg.suppress.find((s) =>
    s.rule === f.ruleId && (s.path === undefined || (f.file !== undefined && globToRegExp(s.path).test(f.file))));
}
