import { NativePurchases } from "@capgo/native-purchases";
import { usePremium } from "./usePremium";

export function DiscountOfferPage() {
  const premium = usePremium();
  if (premium) return null;
  return <button onClick={() => NativePurchases.purchaseProduct({ productIdentifier: "pro_yearly_discount" })}>Get 50% off</button>;
}
