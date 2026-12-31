import AppIntents
import SwiftUI
import WidgetKit

/// The widget's settings: which list its first shortcut opens. Free text, not a picker of the user's lists,
/// because the widget holds no user data and can't read them.
struct QuickLinksIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "QuickList"
  static var description = IntentDescription("Choose the list the first shortcut opens.")

  // A literal: App Intents need a compile-time constant here. Keep it equal to WidgetCopy.defaultList.
  @Parameter(title: "List name", default: "Groceries")
  var listName: String
}

struct QuickLinksEntry: TimelineEntry {
  let date: Date
  let listName: String
}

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

/// One shortcut: an icon over a short name, or the icon alone when the text size leaves no room for the name.
private struct ShortcutButton: View {
  let url: URL
  let systemImage: String
  let title: String
  let accessibilityLabel: String

  var body: some View {
    Link(destination: url) {
      ZStack {
        RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.fill.tertiary)
        ViewThatFits {
          VStack(spacing: 2) {
            Image(systemName: systemImage).widgetAccentable()
            Text(title).font(.caption).lineLimit(1).foregroundStyle(.primary)
          }
          Image(systemName: systemImage).widgetAccentable()
        }
        .padding(4)
      }
      .frame(minHeight: 44)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(accessibilityLabel)
    .accessibilityAddTraits(.isLink)
  }
}

struct QuickLinksView: View {
  let entry: QuickLinksEntry

  private var listName: String {
    let trimmed = entry.listName.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? WidgetCopy.defaultList : trimmed
  }

  var body: some View {
    VStack(spacing: 8) {
      Link(destination: WidgetLink.capture) {
        HStack(spacing: 8) {
          Image(systemName: "square.and.pencil").widgetAccentable()
          Text(WidgetCopy.prompt).foregroundStyle(.secondary).lineLimit(1)
          Spacer(minLength: 0)
        }
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, minHeight: 44)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.fill.tertiary))
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(WidgetCopy.jotLabel)
      .accessibilityAddTraits(.isLink)

      HStack(spacing: 8) {
        ShortcutButton(
          url: WidgetLink.list(named: listName), systemImage: "list.bullet", title: listName,
          accessibilityLabel: WidgetCopy.open(listName))
        ShortcutButton(
          url: WidgetLink.lists, systemImage: "tray.full", title: WidgetCopy.listsLabel,
          accessibilityLabel: WidgetCopy.openLists)
        ShortcutButton(
          url: WidgetLink.search, systemImage: "magnifyingglass", title: WidgetCopy.searchLabel,
          accessibilityLabel: WidgetCopy.searchNotes)
      }
    }
    .containerBackground(.background, for: .widget)
  }
}

struct QuickLinksWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "QuickLinksWidget", intent: QuickLinksIntent.self, provider: QuickLinksProvider()) {
      entry in QuickLinksView(entry: entry)
    }
    .configurationDisplayName(WidgetCopy.appName)
    .description("Jot a note, or jump to a list, Lists or search.")
    .supportedFamilies([.systemMedium])
  }
}
