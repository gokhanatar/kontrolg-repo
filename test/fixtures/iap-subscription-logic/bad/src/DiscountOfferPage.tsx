import { NativePurchases } from "@capgo/native-purchases";

export function DiscountOfferPage() {
  return <button onClick={() => NativePurchases.purchaseProduct({ productIdentifier: "pro_yearly_discount" })}>Get 50% off</button>;
}
