import AppIntents
import Foundation

/// Types (or dictates) a note without opening the app: the system asks for the words, and the intent leaves one
/// file in the App Group drop box that the app imports the next time it opens, the way it does for the Share extension.
///
/// What it does not do: open the app (`openAppWhenRun` false), reach the network, hold a token, or read or show any
/// existing note. Locked phone: `authenticationPolicy` is `alwaysAllowed` on purpose, because the point is a note from
/// the Lock Screen's control. Only this write-a-new-note action runs unlocked, so there is nothing else for it to show.
@available(iOS 18.0, *)
struct JotTextIntent: AppIntent {
  static let title: LocalizedStringResource = "Jot a note"
  static let description = IntentDescription("Type or dictate a note and save it to QuickList without opening the app.")
  static let openAppWhenRun = false
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

  /// Optional so the system does not ask before `perform` runs: a phone nobody is signed in on never shows the prompt.
  /// It must be in the parameter summary, or `requestValue` does nothing on iOS 18.
  @Parameter(title: "Note", requestValueDialog: "What do you want to jot down?")
  var note: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Jot \(\.$note)")
  }

  private static func say(_ message: String) -> IntentDialog { IntentDialog(stringLiteral: message) }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let container: InboxContainer
    do {
      container = try InboxContainer()
    } catch {
      return .result(dialog: Self.say(WidgetCopy.jotCannotSave))
    }
    guard let owner = container.readOwner() else {
      return .result(dialog: Self.say(WidgetCopy.jotSignedOut))
    }
    let words: String
    if let given = note {
      words = given
    } else {
      words = try await $note.requestValue(Self.say(WidgetCopy.jotAsk))
    }
    let text = TextSanitizer.noteText(from: words)
    guard !text.isEmpty else { return .result(dialog: Self.say(WidgetCopy.jotNothingToSave)) }
    guard text.utf16.count <= ShareConstants.textMaxUTF16 else { return .result(dialog: Self.say(WidgetCopy.jotTooLong)) }
    // The phone can change accounts while the prompt is open: write nothing unless the same one is still signed in.
    guard container.readOwner()?.ownerId == owner.ownerId else { return .result(dialog: Self.say(WidgetCopy.jotSignedOut)) }
    let capture = SharedCapture(
      clientId: UUID().uuidString.lowercased(), capturedAt: Date(), ownerId: owner.ownerId, text: text)
    do {
      try InboxWriter(container: container, protection: .completeUnlessOpen).write(capture)
    } catch ShareError.inboxFull {
      return .result(dialog: Self.say(WidgetCopy.jotInboxFull))
    } catch {
      return .result(dialog: Self.say(WidgetCopy.jotCannotSave))
    }
    return .result(dialog: Self.say(WidgetCopy.jotSaved))
  }
}
