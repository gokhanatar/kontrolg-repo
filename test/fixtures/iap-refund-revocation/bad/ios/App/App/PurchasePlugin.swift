import Capacitor
import StoreKit

@objc(PurchasePlugin)
public class PurchasePlugin: CAPPlugin, CAPBridgedPlugin {
  public let identifier = "PurchasePlugin"
  public let jsName = "Purchase"
  public let pluginMethods: [CAPPluginMethod] = []
}
