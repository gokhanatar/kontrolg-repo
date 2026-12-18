import type { Rule } from '../types.js';
import { bundleNotes, hasReviewSources, runReviewRules } from './_shared/review-engine.js';

/**
 * Code that hides or bypasses behaviour from App Review: unlock switches,
 * reviewer detection, obfuscation, remote UI, staff grants, debug menus.
 * BLOCK checks are errors; CONFIRM checks are warnings the project can
 * suppress with a reason.
 */

const CHECKS = [
  'ENV-FORCE-UNLOCK', 'REVIEW-DETECTION', 'JS-OBFUSCATION', 'BUNDLE-OBFUSCATED', 'REMOTE-APP-URL',
  'QUERY-MODE', 'STAFF-GRANT', 'VARIANT-LEAK', 'DEBUG-MENU', 'LOCAL-ENTITLEMENT',
  'STAFF-ENTITLEMENT-WRITE', 'LIVE-UPDATE',
];

export const reviewHiddenFeatures: Rule = {
  id: 'review/hidden-features',
  title: 'No hidden, dormant or review-aware behaviour',
  category: 'store-review',
  severity: 'error',
  references: ['App Store 2.5.19 (hidden or undocumented features)', 'App Store 2.5.2', 'App Store 3.1.1', 'App Store 5.6'],
  rationale:
    'App Review treats hidden or undocumented functionality as grounds for removal. Unlock switches, debug menus, ' +
    'reviewer detection, obfuscated bundles, remotely loaded UI and staff grant paths all change what the reviewer sees ' +
    'compared with what ships. A production build must contain only behaviour users and reviewers can both reach.',

  applies: hasReviewSources,

  check(ctx) {
    return { findings: runReviewRules(ctx, this.id, CHECKS), notes: bundleNotes(ctx) };
  },
};
