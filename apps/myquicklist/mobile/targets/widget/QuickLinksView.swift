import SwiftUI
import WidgetKit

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
