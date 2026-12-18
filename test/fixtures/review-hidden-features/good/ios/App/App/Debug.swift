import Foundation

#if DEBUG
func enableDebugMenu() {
    let debugMenu = DebugMenu()
    debugMenu.show()
}
#endif
