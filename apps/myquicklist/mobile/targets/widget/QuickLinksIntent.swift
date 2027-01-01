import AppIntents
import WidgetKit

/// The widget's settings: which list its first shortcut opens. Free text, not a picker of the user's lists,
/// because the widget holds no user data and can't read them.
struct QuickLinksIntent: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "QuickList"
  static let description = IntentDescription("Choose the list the first shortcut opens.")

  // A literal: App Intents need a compile-time constant here. WidgetCopy.defaultList must equal it.
  @Parameter(title: "List name", default: "Groceries")
  var listName: String
}
