import Foundation

/// How the extension ends. Saved and finished both complete the request, so the whole share sheet goes away;
/// only Cancel cancels it, which tells the host app nothing was done.
enum ShareCloseReason {
  case saved
  case finished
  case cancelled
}
