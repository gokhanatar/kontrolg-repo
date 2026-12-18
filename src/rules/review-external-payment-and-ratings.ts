import type { Rule } from '../types.js';
import { bundleNotes, hasReviewSources, runReviewRules } from './_shared/review-engine.js';

/**
 * Two policy traps that come from app code, not store configuration:
 * links out to a web checkout, and custom rating screens that gate the store prompt.
 */

const CHECKS = ['EXTERNAL-PURCHASE', 'REVIEW-GATING'];

export const reviewExternalPaymentAndRatings: Rule = {
  id: 'review/external-payment-and-ratings',
  title: 'No external checkout links and no review gating',
  category: 'store-review',
  severity: 'warning',
  references: ['App Store 3.1.1(a)', 'App Store 3.1.3', 'App Store 5.6.1', 'Google Play In-App Review policy'],
  rationale:
    'Digital content must be sold through in-app purchase; a link to a web checkout is rejected unless a store entitlement allows it. ' +
    'A custom star screen that routes only happy users to the store prompt is review gating, which both stores forbid.',

  applies: hasReviewSources,

  check(ctx) {
    return { findings: runReviewRules(ctx, this.id, CHECKS), notes: bundleNotes(ctx) };
  },
};
