import SwiftUI
import UIKit

/// The extension's state: what was shared, the words in the box, and whether a note was written. It holds no tokens and
/// makes no network or keychain calls; a note only ever goes to a file in the App Group container. It logs nothing.
@MainActor
final class ShareModel: ObservableObject {
  @Published private(set) var phase: SharePhase = .loading(ShareCopy.readingText)
  @Published var text = ""
  @Published private(set) var wasCut = false
  @Published private(set) var saveFailed = false
  @Published private(set) var failureMessage = ShareCopy.cannotSave
  @Published private(set) var focusesEditor = false

  private let items: [NSExtensionItem]
  private let close: (ShareCloseReason) -> Void
  private let clientId = UUID().uuidString.lowercased()
  private let capturedAt = Date()
  private var container: InboxContainer?
  private var owner: SharedInboxOwner?
  private var work: Task<Void, Never>?

  init(items: [NSExtensionItem], close: @escaping (ShareCloseReason) -> Void) {
    self.items = items
    self.close = close
  }

  var showsEditorActions: Bool {
    switch phase {
    case .loading, .editing: return true
    default: return false
    }
  }

  var canSave: Bool {
    phase == .editing && !TextSanitizer.noteText(from: text).isEmpty
  }

  var usedUnits: Int { text.utf16.count }

  func start() {
    guard work == nil else { return }
    work = Task { await load() }
  }

  func cancel() {
    work?.cancel()
    close(.cancelled)
  }

  func done() {
    close(.finished)
  }

  func copyText() {
    UIPasteboard.general.string = text
  }

  /// Keeps the box inside the server's limit, counted in UTF-16 units.
  func textChanged() {
    let fitted = TextSanitizer.fit(text, maxUTF16: ShareConstants.textMaxUTF16)
    if fitted.wasCut {
      text = fitted.text
      wasCut = true
    }
    saveFailed = false
  }

  func save() {
    guard canSave, let container, let owner else { return }
    // The account can change while the sheet is open (another window, a sign-out): a note written under the old id
    // would be shown as saved and then dropped by the app, so write nothing unless the same account is still signed in.
    guard container.readOwner()?.ownerId == owner.ownerId else {
      phase = .signedOut
      return
    }
    let note = TextSanitizer.fit(TextSanitizer.noteText(from: text), maxUTF16: ShareConstants.textMaxUTF16).text
    let capture = SharedCapture(clientId: clientId, capturedAt: capturedAt, ownerId: owner.ownerId, text: note)
    do {
      try InboxWriter(container: container).write(capture)
    } catch {
      saveFailed = true
      failureMessage = (error as? ShareError) == .inboxFull ? ShareCopy.inboxFull : ShareCopy.cannotSave
      AccessibilityNotification.Announcement(failureMessage).post()
      return
    }
    phase = .saved
    UINotificationFeedbackGenerator().notificationOccurred(.success)
    AccessibilityNotification.Announcement(ShareCopy.saved).post()
    Task {
      try? await Task.sleep(for: .seconds(1))
      close(.saved)
    }
  }

  private var phaseMessage: String {
    if case .noText(let message) = phase { return message }
    return ""
  }

  private func load() async {
    guard let container = try? InboxContainer() else {
      phase = .cannotSave
      return
    }
    guard let owner = container.readOwner() else {
      phase = .signedOut
      return
    }
    self.container = container
    self.owner = owner

    switch await SharedItemLoader.payload(from: items) {
    case .text(let shared):
      show(shared, focusing: true)
    case .photos(let photos):
      await read(photos)
    case .unsupported:
      phase = .unsupported
    }
  }

  private func read(_ photos: [NSItemProvider]) async {
    var found: [String] = []
    var unreadable = 0
    for (index, photo) in photos.enumerated() {
      if Task.isCancelled { return }
      phase = .loading(photos.count > 1 ? ShareCopy.readingPhoto(index + 1, of: photos.count) : ShareCopy.readingText)
      guard let words = try? await PhotoTextReader.text(in: photo) else {
        unreadable += 1
        continue
      }
      let cleaned = TextSanitizer.noteText(from: words)
      if !cleaned.isEmpty { found.append(cleaned) }
    }
    if Task.isCancelled { return }
    if found.isEmpty {
      let several = photos.count > 1
      if unreadable > 0 {
        phase = .noText(several ? ShareCopy.cannotReadPhotos : ShareCopy.cannotReadPhoto)
      } else {
        phase = .noText(several ? ShareCopy.noTextInPhotos : ShareCopy.noTextInPhoto)
      }
      AccessibilityNotification.Announcement(phaseMessage).post()
    } else {
      show(found.joined(separator: "\n\n"), focusing: false)
      AccessibilityNotification.Announcement(ShareCopy.photoTextReady).post()
    }
  }

  private func show(_ shared: String, focusing: Bool) {
    let fitted = TextSanitizer.fit(TextSanitizer.stripControlCharacters(shared), maxUTF16: ShareConstants.textMaxUTF16)
    wasCut = fitted.wasCut
    text = fitted.text
    focusesEditor = focusing
    phase = TextSanitizer.noteText(from: fitted.text).isEmpty ? .unsupported : .editing
  }
}
