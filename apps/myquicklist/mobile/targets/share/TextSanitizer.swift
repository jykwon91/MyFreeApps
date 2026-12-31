import Foundation

/// Makes text what the server takes, the way the app does (src/utils/stripControlCharacters.ts).
enum TextSanitizer {
  private static let tab: UInt32 = 9
  private static let newline: UInt32 = 10
  private static let carriageReturn: UInt32 = 13
  private static let lastC0: UInt32 = 0x1F
  private static let delete: UInt32 = 0x7F
  private static let lastC1: UInt32 = 0x9F
  private static let supplementaryPlane: UInt32 = 0xFFFF

  /// C0 controls but tab, newline and carriage return, DEL, and the C1 controls (NEL included).
  private static func isDisallowed(_ value: UInt32) -> Bool {
    if value <= lastC0 { return value != tab && value != newline && value != carriageReturn }
    return value >= delete && value <= lastC1
  }

  static func stripControlCharacters(_ text: String) -> String {
    var kept = String.UnicodeScalarView()
    for scalar in text.unicodeScalars where !isDisallowed(scalar.value) {
      kept.append(scalar)
    }
    return String(kept)
  }

  /// The first `maxUTF16` UTF-16 units, never cutting a surrogate pair in two.
  static func fit(_ text: String, maxUTF16: Int) -> (text: String, wasCut: Bool) {
    guard text.utf16.count > maxUTF16 else { return (text, false) }
    var used = 0
    var kept = String.UnicodeScalarView()
    for scalar in text.unicodeScalars {
      let units = scalar.value > supplementaryPlane ? 2 : 1
      if used + units > maxUTF16 { break }
      used += units
      kept.append(scalar)
    }
    return (String(kept), true)
  }

  /// What JavaScript's `trim()` removes (the app's reader trims with it): Unicode space separators, tab, line feed,
  /// vertical tab, form feed, carriage return, U+2028, U+2029 and U+FEFF. Foundation's `.whitespacesAndNewlines` has all
  /// of these but U+FEFF (and U+0085, which is stripped as a C1 control before any trim).
  private static let trimmed: CharacterSet = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "\u{FEFF}"))

  /// What is saved: control characters out, ends trimmed. Empty means there is nothing to save.
  static func noteText(from text: String) -> String {
    stripControlCharacters(text).trimmingCharacters(in: trimmed)
  }
}
