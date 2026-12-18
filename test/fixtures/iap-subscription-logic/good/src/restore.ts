import { NativePurchases } from "@capgo/native-purchases";

const rank = (p: { level: number }) => p.level;

export async function restore() {
  const restored = await NativePurchases.restorePurchases();
  return [...restored].sort((a, b) => rank(b) - rank(a)).at(0);
}
