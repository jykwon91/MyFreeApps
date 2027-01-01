import AppIntents
import SwiftUI
import WidgetKit

struct QuickLinksWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "QuickLinksWidget", intent: QuickLinksIntent.self, provider: QuickLinksProvider()) {
      entry in QuickLinksView(entry: entry)
    }
    .configurationDisplayName(WidgetCopy.appName)
    .description(WidgetCopy.quickLinksDescription)
    .supportedFamilies([.systemMedium])
  }
}
