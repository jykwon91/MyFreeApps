import SwiftUI
import WidgetKit

struct JotWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "JotWidget", provider: JotProvider()) { _ in JotView() }
      .configurationDisplayName(WidgetCopy.appName)
      .description(WidgetCopy.jotWidgetDescription)
      .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}
