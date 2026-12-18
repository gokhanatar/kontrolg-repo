import WidgetKit
let defaults = UserDefaults(suiteName: "group.example.widget")
let count = defaults?.integer(forKey: "count") ?? 0
