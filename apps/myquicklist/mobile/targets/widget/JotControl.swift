import SwiftUI
import WidgetKit

/// Control Center, the Lock Screen's bottom controls and the Action button: tapping it asks for a note and saves it
/// without opening the app. iOS 18 and later; earlier phones just don't list it (and the Home Screen and Lock Screen
/// widgets keep opening Capture).
@available(iOS 18.0, *)
struct JotControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "JotControl") {
      ControlWidgetButton(action: JotTextIntent()) {
        Label(WidgetCopy.jotControlName, systemImage: "square.and.pencil")
      }
    }
    .displayName(LocalizedStringResource(stringLiteral: WidgetCopy.jotControlName))
    .description(LocalizedStringResource(stringLiteral: WidgetCopy.controlDescription))
  }
}
