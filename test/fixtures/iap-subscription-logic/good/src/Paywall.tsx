import { NativePurchases, PURCHASE_TYPE } from "@capgo/native-purchases";

const LIFETIME = "pro_lifetime";
const SUBS = PURCHASE_TYPE.SUBS;

export async function trialLabel(product: { trialDays: number; id: string }): Promise<string | null> {
  const eligible = await NativePurchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifier: product.id });
  return eligible ? `${product.trialDays} days free` : null;
}

export async function afterLifetime(): Promise<boolean> {
  const sub = await NativePurchases.getActiveSubscription();
  return sub.willCancel === false; // still renewing: show a one-time notice
}

export const ids = [LIFETIME, SUBS];
