import { NativePurchases } from "@capgo/native-purchases";

export const label = (trialDays: number) => `${trialDays} days free`;
export const buy = (id: string) => NativePurchases.purchaseProduct({ productIdentifier: id });
