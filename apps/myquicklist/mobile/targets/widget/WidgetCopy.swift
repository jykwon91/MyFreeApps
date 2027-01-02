import Foundation

/// What the widgets say. Nothing here comes from the user's notes or lists. (The App Intents' own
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
  static let controlDescription = "Tap, then type or dictate a note. It is saved without opening QuickList."
  static let openLabel = "Open QuickList to write"
  static let jotControlName = "Jot a note (type here)"
  static let openControlDescription = "Opens QuickList on the Capture screen, where you write the note, add photos or pick a list."
  static let jotAsk = "What do you want to jot down?"
  static let jotSaved = "Saved to QuickList"
  static let jotSignedOut = "Open QuickList and sign in once."
  static let jotNothingToSave = "There was nothing to save."
  static let jotTooLong = "That note is too long for QuickList (10,000 characters at most), so nothing was saved."
  static let jotInboxFull = "QuickList has notes waiting; open it to sync."
  static let jotCannotSave = "Couldn't save that note. Try again."
  static func open(_ list: String) -> String { "Open \(list)" }
}
