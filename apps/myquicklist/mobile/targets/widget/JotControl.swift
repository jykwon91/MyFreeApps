import SwiftUI
import WidgetKit

/// Control Center, and the Action button when the user assigns it. iOS 18 and later; earlier phones just don't list it.
@available(iOS 18.0, *)
struct JotControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "JotControl") {
      ControlWidgetButton(action: JotNoteIntent()) {
        Label(WidgetCopy.jotLabel, systemImage: "square.and.pencil")
      }
    }
    .displayName(LocalizedStringResource(stringLiteral: WidgetCopy.jotLabel))
    .description(LocalizedStringResource(stringLiteral: WidgetCopy.controlDescription))
  }
}
