import Foundation

/// What the extension says. Nothing here comes from a note.
enum ShareCopy {
  static let title = "QuickList"
  static let save = "Save"
  static let cancel = "Cancel"
  static let done = "Done"
  static let copy = "Copy"
  static let readingText = "Reading text…"
  static let saved = "Saved."
  static let noTextInPhoto = "No text found in this photo."
  static let noTextInPhotos = "No text found in these photos."
  static let cannotReadPhoto = "Couldn't read that photo."
  static let cannotReadPhotos = "Couldn't read those photos."
  static let photoTextReady = "Text found. Review it, then save."
  static let signedOut = "Sign in to QuickList on this phone, then share again."
  static let cannotSave = "Couldn't save this note."
  static let inboxFull = "QuickList has notes waiting; open it to sync."
  static let unsupported = "QuickList can't save this kind of item."
  static let tooLong = "Only the first 10,000 characters fit, so the rest was left out."
  static let editorLabel = "Note"

  static func readingPhoto(_ number: Int, of total: Int) -> String {
    "Reading photo \(number) of \(total)…"
  }

  static func counter(used: String, max: String) -> String {
    "\(used) / \(max)"
  }

  static func counterSpoken(used: String, max: String) -> String {
    "\(used) of \(max) characters"
  }
}
