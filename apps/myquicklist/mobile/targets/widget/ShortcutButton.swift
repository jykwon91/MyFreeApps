import SwiftUI

/// One shortcut: an icon over a short name, or the icon alone when the text size leaves no room for the name.
struct ShortcutButton: View {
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
