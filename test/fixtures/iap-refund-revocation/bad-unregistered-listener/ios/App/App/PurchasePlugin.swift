import Capacitor
import StoreKit

@objc(PurchasePlugin)
public class PurchasePlugin: CAPPlugin, CAPBridgedPlugin {
  public let identifier = "PurchasePlugin"
  public let jsName = "Purchase"
  public let pluginMethods: [CAPPluginMethod] = []

  public override func load() {
    Task {
      for await result in Transaction.updates {
        if case .verified(let tx) = result, tx.revocationDate != nil {
          notifyListeners("revoked", data: ["id": tx.productID])
        }
      }
    }
  }
}
