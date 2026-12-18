import { Purchases } from "@revenuecat/purchases-capacitor";

export async function loadPro(): Promise<boolean> {
  const { customerInfo } = await Purchases.getCustomerInfo();
  return Object.keys(customerInfo.entitlements.active).length > 0;
}

void Purchases.addCustomerInfoUpdateListener(() => void loadPro());
