import { NativePurchases, PURCHASE_TYPE } from "@capgo/native-purchases";

const LIFETIME = "pro_lifetime";
const SUBS = PURCHASE_TYPE.SUBS;

export function Paywall({ product }: { product: { trialDays: number } }) {
  const label = `${product.trialDays} days free`;
  return <button onClick={() => NativePurchases.purchaseProduct({ productIdentifier: LIFETIME })}>{label} {SUBS}</button>;
}
