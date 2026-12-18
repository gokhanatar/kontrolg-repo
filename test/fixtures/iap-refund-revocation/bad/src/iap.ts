import { NativePurchases } from "@capgo/native-purchases";

export async function loadPro(): Promise<boolean> {
  const { purchases } = await NativePurchases.getPurchases({ productType: "inapp" });
  return purchases.length > 0;
}
