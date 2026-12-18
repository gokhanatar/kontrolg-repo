import type { Finding, Rule } from '../types.js';
import { collectSources, hasReviewSources, ruleHits, scanFiles } from './_shared/review-engine.js';
import { AI_GENERATION_PATTERN, FEATURES, SAFEGUARDS } from './_shared/review-rules-data.js';

/**
 * Apps with user-generated content, AI content generation or stranger matching
 * must ship the safeguards App Review expects: report, block, filter, contact,
 * terms (plus an age gate for dating or anonymous chat).
 */

export const reviewUgcSafeguards: Rule = {
  id: 'review/ugc-safeguards',
  title: 'User content, AI generation and anonymous chat need safeguards',
  category: 'store-review',
  severity: 'error',
  references: ['App Store 1.2 (user-generated content)', 'App Store 5 (safety)'],
  rationale:
    'Apps that host user content, generate content with AI or match strangers must let users report content, block abusers, ' +
    'rely on filtering, reach the developer and accept terms. Missing safeguards are a standard 1.2 rejection and can ' +
    'violate the Developer Code of Conduct after notice.',

  applies: hasReviewSources,

  check(ctx) {
    const s = collectSources(ctx);
    const haystack = [...s.src, ...s.i18n];
    const findings: Finding[] = [];
    const notes: string[] = [];

    for (const ft of FEATURES) {
      const evidence =
        ft.pattern === 'ai-generation'
          ? ruleHits(ctx, { scope: ['src', 'config'], pattern: AI_GENERATION_PATTERN }).filter((h) => !h.guarded)
          : scanFiles(s.src, new RegExp(ft.pattern, 'i'), 'src', { guard: true }).filter((h) => !h.guarded);
      if (!evidence.length) continue;

      const missing = ft.requires.filter((k) => !haystack.some((f) => new RegExp(SAFEGUARDS[k], 'i').test(f.text)));
      const first = evidence[0]!;
      if (!missing.length) {
        notes.push(`${ft.id}: ${ft.requires.join(', ')} all present`);
        continue;
      }
      findings.push({
        ruleId: this.id,
        severity: 'error',
        file: first.file,
        line: first.line,
        evidence: first.snippet,
        message: `${ft.id} (${ft.guideline}): ${ft.title} detected in ${evidence.length} place(s); missing safeguards: ${missing.join(', ')}`,
        fix: `Add the missing safeguards (${missing.map((m) => FIX_HINT[m]).join('; ')}) or, if they live outside the app source (for example server-side moderation), suppress this finding with a reason that names where.`,
      });
    }
    return { findings, notes };
  },
};

const FIX_HINT = {
  report: 'a report action on content and users',
  block: 'a way to block or mute a user',
  filter: 'text/content filtering or moderation',
  contact: 'a visible contact or support route',
  terms: 'terms of use that users accept',
  ageGate: 'an age gate or age confirmation',
} as const;
