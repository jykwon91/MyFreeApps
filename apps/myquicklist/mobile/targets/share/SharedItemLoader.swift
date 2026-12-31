import Foundation
import UniformTypeIdentifiers

/// Reads what was shared. A web link becomes its page title (if any), a newline and the link; plain text stays as it is;
/// images are only handed on, to be read one at a time. Nothing is written anywhere.
enum SharedItemLoader {
  static func payload(from items: [NSExtensionItem]) async -> SharedPayload {
    let providers = items.flatMap { $0.attachments ?? [] }

    if let provider = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.url.identifier) }),
       let url = await loadURL(from: provider), isWebLink(url) {
      return .text(linkText(url: url, title: pageTitle(in: items, url: url)))
    }
    if let provider = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }),
       let text = await loadText(from: provider) {
      return .text(text)
    }
    let photos = providers.filter { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }
    if !photos.isEmpty { return .photos(Array(photos.prefix(ShareConstants.maxPhotos))) }
    return .unsupported
  }

  private static func isWebLink(_ url: URL) -> Bool {
    guard let scheme = url.scheme?.lowercased() else { return false }
    return (scheme == "http" || scheme == "https") && url.host != nil
  }

  private static func pageTitle(in items: [NSExtensionItem], url: URL) -> String? {
    for item in items {
      for candidate in [item.attributedTitle?.string, item.attributedContentText?.string] {
        let title = candidate?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if !title.isEmpty && title != url.absoluteString { return title }
      }
    }
    return nil
  }

  private static func linkText(url: URL, title: String?) -> String {
    guard let title else { return url.absoluteString }
    return title + "\n" + url.absoluteString
  }

  private static func loadURL(from provider: NSItemProvider) async -> URL? {
    await withCheckedContinuation { continuation in
      provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
        switch item {
        case let url as URL: continuation.resume(returning: url)
        case let text as String: continuation.resume(returning: URL(string: text))
        default: continuation.resume(returning: nil)
        }
      }
    }
  }

  private static func loadText(from provider: NSItemProvider) async -> String? {
    await withCheckedContinuation { continuation in
      provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
        switch item {
        case let text as String: continuation.resume(returning: text)
        case let text as NSAttributedString: continuation.resume(returning: text.string)
        case let data as Data: continuation.resume(returning: String(data: data, encoding: .utf8))
        default: continuation.resume(returning: nil)
        }
      }
    }
  }
}
