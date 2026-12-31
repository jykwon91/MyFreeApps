import Foundation

/// What the host app handed to the extension.
enum SharedPayload {
  case text(String)
  case photos([NSItemProvider])
  case unsupported
}
