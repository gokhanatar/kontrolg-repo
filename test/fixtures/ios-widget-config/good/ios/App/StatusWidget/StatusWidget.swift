import WidgetKit
let defaults = UserDefaults(suiteName: "group.example.shared")
let count = defaults?.integer(forKey: "count") ?? 0
