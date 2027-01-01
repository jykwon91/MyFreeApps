import WidgetKit

struct QuickLinksProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> QuickLinksEntry {
    QuickLinksEntry(date: Date(), listName: WidgetCopy.defaultList)
  }

  func snapshot(for configuration: QuickLinksIntent, in context: Context) async -> QuickLinksEntry {
    QuickLinksEntry(date: Date(), listName: configuration.listName)
  }

  func timeline(for configuration: QuickLinksIntent, in context: Context) async -> Timeline<QuickLinksEntry> {
    Timeline(entries: [QuickLinksEntry(date: Date(), listName: configuration.listName)], policy: .never)
  }
}
