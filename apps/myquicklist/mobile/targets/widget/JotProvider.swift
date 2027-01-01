import WidgetKit

struct JotProvider: TimelineProvider {
  func placeholder(in context: Context) -> JotEntry { JotEntry(date: Date()) }

  func getSnapshot(in context: Context, completion: @escaping (JotEntry) -> Void) {
    completion(JotEntry(date: Date()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<JotEntry>) -> Void) {
    // Nothing in it changes, so there is nothing to refresh.
    completion(Timeline(entries: [JotEntry(date: Date())], policy: .never))
  }
}
