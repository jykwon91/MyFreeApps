import Foundation

/// What the extension is showing.
enum SharePhase: Equatable {
  case loading(String)
  case editing
  case noText(String)
  case signedOut
  case cannotSave
  case unsupported
  case saved
}
