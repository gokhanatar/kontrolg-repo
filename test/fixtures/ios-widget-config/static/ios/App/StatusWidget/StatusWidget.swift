import WidgetKit
struct Launcher: Widget { var body: some WidgetConfiguration { StaticConfiguration(kind: "launcher", provider: P()) { E() } } }
