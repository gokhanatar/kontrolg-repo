import WidgetKit
let defaults = UserDefaults(suiteName: "group.example.shared")
defaults?.set(3, forKey: "count")
WidgetCenter.shared.reloadAllTimelines()
