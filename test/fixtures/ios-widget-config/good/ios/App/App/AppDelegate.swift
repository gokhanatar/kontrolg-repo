import WidgetKit
let defaults = UserDefaults(suiteName: "group.example.shared")
func save(_ n: Int) {
  defaults?.set(n, forKey: "count")
  WidgetCenter.shared.reloadAllTimelines()
}
