import { NativePurchases } from '@capgo/native-purchases';

// Lets QA test paid features without buying them.
export const forcePro = import.meta.env.VITE_FORCE_PREMIUM === '1';

export async function hasPro(): Promise<boolean> {
  if (forcePro) return true;
  const { purchases } = await NativePurchases.getPurchases({ productType: 'inapp' });
  return purchases.some((p) => p.productIdentifier === 'pocketledger.pro');
}
