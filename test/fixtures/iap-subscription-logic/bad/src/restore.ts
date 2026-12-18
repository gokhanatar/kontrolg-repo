import { NativePurchases } from "@capgo/native-purchases";

export async function restore() {
  const restored = await NativePurchases.restorePurchases();
  return restored[0];
}
