import { NativePurchases } from "@capgo/native-purchases";

export const PRODUCT = "pro_monthly";

export async function loadPro(): Promise<boolean> {
  const { purchases } = await NativePurchases.getPurchases({ productType: "subs", onlyCurrentEntitlements: true });
  return purchases.some((p) => !p.revocationDate && p.purchaseState === "1");
}
