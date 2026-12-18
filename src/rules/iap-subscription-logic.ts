import path from 'node:path';
import { lineAt, lineOf } from '../context.js';
import type { Finding, Rule, SourceFile } from '../types.js';

/**
 * Static checks on how purchase and paywall code treats subscribers. The
 * checks read source text only; they cannot see store configuration.
 */

const PURCHASE_CODE = /purchase|subscription|NativePurchases|RevenueCat|StoreKit/i;
const PURCHASE_FILE = /NativePurchases|purchaseProduct|StoreKit|RevenueCat|Purchases\.|paywall|monetize|iap/i;
const PURCHASE_FILE_C4 = /NativePurchases|purchaseProduct|StoreKit|RevenueCat|Purchases\.|paywall|monetize/i;
const OFFER_PAGE = /(backup|offer|discount|winback|retention)[a-z]*(page|screen)?\.(tsx|jsx)$/i;

function appSources(files: SourceFile[]): SourceFile[] {
  return files.filter((f) => !/public\/assets/.test(f.path));
}

export const iapSubscriptionLogic: Rule = {
  id: 'iap/subscription-logic',
  title: 'Subscription UI treats subscribers and trials correctly',
  category: 'payments',
  severity: 'warning',
  references: ['App Store 3.1.2 (Subscriptions)', 'App Store 3.1.1 (In-App Purchase)'],
  rationale:
    'Purchase code that ignores the user\'s current entitlement misleads or double-charges them: a free-trial claim shown to a user ' +
    'who is not eligible, an offer page shown to a paying subscriber, a restore that picks the wrong plan, or a lifetime purchase that ' +
    'leaves an auto-renewing subscription running. These pass the build and fail in review or in refunds.',

  applies(ctx) {
    const src = appSources(ctx.files(['src'], /\.(tsx?|jsx?)$/, { skip: ['dist'] }));
    return src.some((f) => PURCHASE_CODE.test(f.text)) || 'no purchase or subscription code in src/';
  },

  check(ctx) {
    const src = appSources(ctx.files(['src'], /\.(tsx?|jsx?)$/, { skip: ['dist'] }));
    const findings: Finding[] = [];
    const emit = (f: Omit<Finding, 'ruleId' | 'severity'> & { severity?: Finding['severity'] }) =>
      findings.push({ ruleId: this.id, severity: this.severity, ...f });

    // C1e: lifetime + subscription sold together, but nobody reads the renewal state.
    const sellsLifetime = src.some((f) => PURCHASE_FILE.test(f.text) && /lifetime|NON_CONSUMABLE|nonConsumable|PURCHASE_TYPE\.INAPP/i.test(f.text));
    const sellsSubs = src.some((f) => PURCHASE_FILE.test(f.text) && /PURCHASE_TYPE\.SUBS|AUTO_RENEWABLE|autoRenewable|subscriptionGroup|productType\s*:\s*['"]subs/i.test(f.text));
    if (sellsLifetime && sellsSubs && !src.some((f) => /willCancel|willAutoRenew|autoRenewStatus|isAutoRenewing/.test(f.text))) {
      emit({
        message: 'C1e a lifetime purchase is sold next to subscriptions, but no code reads whether the subscription still auto-renews. Buying lifetime does not cancel it, so the user keeps being charged',
        fix: 'After a lifetime purchase, read the active subscription (willCancel / autoRenewStatus) and, if it still renews, show a one-time notice that the subscription must be cancelled in the store.',
      });
    }

    // C2: restore must choose the highest plan, not the first one returned.
    for (const f of src) {
      const m = /restored\[0\]/.exec(f.text);
      if (!m) continue;
      emit({
        file: f.path,
        line: lineOf(f.text, m.index),
        evidence: lineAt(f.text, m.index),
        message: 'C2 restore uses restored[0]: with several entitlements (e.g. monthly then yearly) the wrong plan can be shown',
        fix: 'Sort the restored purchases by plan level and use the highest one.',
      });
    }

    // C3: an offer / discount page must not be shown to someone who already pays.
    for (const f of src.filter((x) => OFFER_PAGE.test(path.basename(x.path)))) {
      const m = /purchaseProduct|purchase\(/.exec(f.text);
      if (!m) continue;
      if (/usePremium\(|isPremium|hasPremium|isPro\b|activeEntitlement/.test(f.text)) continue;
      emit({
        file: f.path,
        line: lineOf(f.text, m.index),
        evidence: lineAt(f.text, m.index),
        message: 'C3 offer page starts a purchase without checking the current entitlement, so a paying subscriber can be shown a discount offer',
        fix: 'Read the premium/entitlement state at the top of the page and return early (or redirect) when the user already has access.',
      });
    }

    // C4: a "free trial" claim must be gated on eligibility, not on the product merely having an offer.
    // Only the app's own purchase/paywall code counts: a file that never calls a purchase API does not advertise a trial.
    const trialFile = src.find((f) => PURCHASE_FILE_C4.test(f.text) && /introductoryPrice|introDays|trialDays|freeTrial/i.test(f.text));
    if (trialFile) {
      const swift = ctx.files(['ios/App'], /\.swift$/, { skip: ['dist', 'public'] });
      const eligible =
        swift.some((f) => /isEligibleForIntroOffer/.test(f.text)) ||
        src.some((f) => /isEligibleForIntroOffer|checkTrialOrIntroductoryPriceEligibility|introEligibility/i.test(f.text));
      if (!eligible) {
        const m = /introductoryPrice|introDays|trialDays|freeTrial/i.exec(trialFile.text)!;
        emit({
          severity: 'error',
          file: trialFile.path,
          line: lineOf(trialFile.text, m.index),
          evidence: lineAt(trialFile.text, m.index),
          message: 'C4 the paywall advertises a free trial without an eligibility check. The product\'s introductory offer says a trial is configured, not that this user qualifies',
          fix: 'Check eligibility (StoreKit isEligibleForIntroOffer, or checkTrialOrIntroductoryPriceEligibility) before showing "X days free".',
        });
      }
    }
    return { findings };
  },
};
