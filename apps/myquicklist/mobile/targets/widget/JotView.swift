import SwiftUI
import WidgetKit

/// Small tile and the Lock Screen widgets: each one opens Capture.
struct JotView: View {
  @Environment(\.widgetFamily) private var family

  var body: some View {
    content
      .widgetURL(WidgetLink.capture)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(WidgetCopy.jotLabel)
      .accessibilityAddTraits(.isLink)
      .containerBackground(.background, for: .widget)
  }

  @ViewBuilder
  private var content: some View {
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "square.and.pencil").font(.title2).widgetAccentable()
      }
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 2) {
        Text(WidgetCopy.prompt).font(.headline).widgetAccentable()
        Text(WidgetCopy.appName).font(.caption).foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    case .accessoryInline:
      Label(WidgetCopy.inlinePrompt, systemImage: "square.and.pencil")
    default:
      ZStack {
        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(.fill.tertiary)
        ViewThatFits {
          VStack(spacing: 8) {
            Image(systemName: "square.and.pencil").font(.largeTitle).widgetAccentable()
            Text(WidgetCopy.prompt).font(.subheadline).foregroundStyle(.primary)
          }
          Image(systemName: "square.and.pencil").font(.largeTitle).widgetAccentable()
        }
        .padding(8)
      }
    }
  }
}
