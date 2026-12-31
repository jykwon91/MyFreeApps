import Foundation

/// What the widgets say. Nothing here comes from the user's notes or lists.
enum WidgetCopy {
  static let prompt = "Jot it down…"
  static let appName = "QuickList"
  static let defaultList = "Groceries"
  static let jotLabel = "Jot a note"
  static let listsLabel = "Lists"
  static let searchLabel = "Search"
  static let openLists = "Open Lists"
  static let searchNotes = "Search notes"
  static func open(_ list: String) -> String { "Open \(list)" }
}
