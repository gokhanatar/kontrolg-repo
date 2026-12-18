export async function isPro(): Promise<boolean> {
  const { purchases } = await Store.getPurchases();
  return purchases.length > 0;
}
