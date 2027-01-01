import Foundation

/// What the widgets say. Nothing here comes from the user's notes or lists. (The two App Intents' own
/// `title` and `@Parameter` strings stay literals in their files: App Intents need compile-time constants.)
enum WidgetCopy {
  static let prompt = "Jot it down…"
  static let inlinePrompt = "Jot it down"
  static let appName = "QuickList"
  /// Equal to the default in QuickLinksIntent.swift; test_conformance_phone_apps.py keeps them in step.
  static let defaultList = "Groceries"
  static let jotLabel = "Jot a note"
  static let listsLabel = "Lists"
  static let searchLabel = "Search"
  static let openLists = "Open Lists"
  static let searchNotes = "Search notes"
  static let jotWidgetDescription = "Jot a note down from your Home Screen or Lock Screen."
  static let quickLinksDescription = "Jot a note, or jump to a list, Lists or search."
  static let controlDescription = "Opens QuickList ready for a note."
  static func open(_ list: String) -> String { "Open \(list)" }
}
