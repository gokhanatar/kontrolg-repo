import type { Rule } from '../types.js';
import { iapRefundRevocation } from './iap-refund-revocation.js';
import { iapSubscriptionLogic } from './iap-subscription-logic.js';
import { noRemoteAssets } from './no-remote-assets.js';
import { securityBackendHardening } from './security-backend-hardening.js';
import { reviewHiddenFeatures } from './review-hidden-features.js';
import { reviewUgcSafeguards } from './review-ugc-safeguards.js';
import { reviewPermissionDeniedPath } from './review-permission-denied-path.js';
import { reviewExternalPaymentAndRatings } from './review-external-payment-and-ratings.js';
import { storeTrademarks } from './store-trademarks.js';
import { i18nPermissionStrings } from './i18n-permission-strings.js';
import { releaseWhatsNew } from './release-whats-new.js';
import { iosWidgetConfig } from './ios-widget-config.js';
import { layoutSafeArea } from './layout-safe-area.js';
import { layoutSheetFocus } from './layout-sheet-focus.js';

/** Registry. Order is report order: highest-stakes areas first. */
export const ALL_RULES: Rule[] = [
  // App Review: what gets a build rejected
  reviewHiddenFeatures,
  reviewUgcSafeguards,
  reviewPermissionDeniedPath,
  reviewExternalPaymentAndRatings,
  storeTrademarks,
  // Money: what loses revenue or grants access for free
  iapRefundRevocation,
  iapSubscriptionLogic,
  // Backend
  securityBackendHardening,
  // What ships broken on a real device
  i18nPermissionStrings,
  noRemoteAssets,
  layoutSafeArea,
  layoutSheetFocus,
  iosWidgetConfig,
  releaseWhatsNew,
];
