import Foundation

/// Every URL a widget or the control opens. Only the app's own myquicklist:// scheme, only the routes
/// app/+native-intent allows, and never any note text. test_conformance_phone_apps.py checks this file
/// against src/constants/widgetLinks.ts.
enum WidgetLink {
  static let capture = URL(string: "myquicklist://capture")!
  static let lists = URL(string: "myquicklist://lists")!
  static let search = URL(string: "myquicklist://lists?search=1")!

  /// The list named in the widget's settings. The app finds it by name, so a renamed list opens Lists
  /// with a "Couldn't find that list." toast instead of a wrong list.
  static func list(named name: String) -> URL {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty,
      let encoded = trimmed.addingPercentEncoding(withAllowedCharacters: .alphanumerics),
      let url = URL(string: "myquicklist://lists?name=\(encoded)")
    else { return lists }
    return url
  }
}
