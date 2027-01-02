import SwiftUI
import WidgetKit

/// A second control for people who would rather land in the app's Capture screen (photos, lists) than type a quick note.
@available(iOS 18.0, *)
struct OpenControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "OpenControl") {
      ControlWidgetButton(action: OpenCaptureIntent()) {
        Label(WidgetCopy.openLabel, systemImage: "arrow.up.forward.app")
      }
    }
    .displayName(LocalizedStringResource(stringLiteral: WidgetCopy.openLabel))
    .description(LocalizedStringResource(stringLiteral: WidgetCopy.openControlDescription))
  }
}
