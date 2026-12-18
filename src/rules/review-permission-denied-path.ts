import type { Rule } from '../types.js';
import { bundleNotes, hasReviewSources, runReviewRules } from './_shared/review-engine.js';

/**
 * Reviewers deny permissions and switch Location Services off. A permission request
 * that never settles leaves the screen waiting forever.
 */

const CHECKS = ['PERMISSION-WAIT-NATIVE', 'LOCATION-NO-FAILURE', 'GEOLOCATION-NO-TIMEOUT'];

export const reviewPermissionDeniedPath: Rule = {
  id: 'review/permission-denied-path',
  title: 'Permission requests always settle',
  category: 'store-review',
  severity: 'warning',
  references: ['App Store 5.1.5 (location services)', 'App Store 5.1.1', 'App Store 2.1 (app completeness)'],
  rationale:
    'If the permission callback never fires because the user denied access or the system service is off, the JS side waits forever and the app hangs. ' +
    'Reviewers test exactly this path. Every pending request needs a timeout or failure branch, and the app must work without the permission.',

  applies: hasReviewSources,

  check(ctx) {
    return { findings: runReviewRules(ctx, this.id, CHECKS), notes: bundleNotes(ctx) };
  },
};
