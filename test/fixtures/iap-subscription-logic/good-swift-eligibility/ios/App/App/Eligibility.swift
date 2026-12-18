import StoreKit

func eligible(_ p: Product) async -> Bool {
  await p.subscription?.isEligibleForIntroOffer ?? false
}
