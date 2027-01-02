import Foundation

/// Why a note couldn't be kept. Never carries the note's words.
enum ShareError: Error {
  case containerUnavailable
  case encodingFailed
}
