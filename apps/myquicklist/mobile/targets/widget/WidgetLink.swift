import Foundation

/// The only place a URL is built. Every URL a widget or the control opens is the app's own myquicklist://
/// scheme, a route app/+native-intent allows, and never any note text. test_conformance_phone_apps.py
/// checks this file against src/constants/widgetLinks.ts and refuses URL construction anywhere else.
enum WidgetLink {
  static let capture = URL(string: "myquicklist://capture")!
  static let lists = URL(string: "myquicklist://lists")!
  static let search = URL(string: "myquicklist://lists?search=1")!

  /// RFC 3986 unreserved characters: everything else in a list name, & and # included, is percent-encoded.
  private static let unreserved = CharacterSet(
    charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

  /// The list named in the widget's settings. The app finds it by name, so a renamed list opens Lists
  /// with a "Couldn't find that list." toast instead of a wrong list.
  static func list(named name: String) -> URL {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty,
      let encoded = trimmed.addingPercentEncoding(withAllowedCharacters: unreserved)
    else { return lists }
    var components = URLComponents()
    components.scheme = "myquicklist"
    components.host = "lists"
    components.percentEncodedQueryItems = [URLQueryItem(name: "name", value: encoded)]
    return components.url ?? lists
  }
}
