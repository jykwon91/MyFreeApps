import AppIntents

/// What the "Open QuickList" control runs. A control can't open a URL by itself: its intent runs in the
/// extension and hands the system an OpenURLIntent, which opens the app on Capture.
@available(iOS 18.0, *)
struct OpenCaptureIntent: AppIntent {
  static let title: LocalizedStringResource = "Open QuickList"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(WidgetLink.capture))
  }
}
