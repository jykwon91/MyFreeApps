import Foundation

/// The contract with the app's drop box reader (src/features/outbox/parseSharedCapture.ts). Every value here equals its
/// TypeScript twin in src/constants/sharedInbox.ts and @myquicklist/api-client's entryLimits; test_conformance_share_extension.py
/// fails when one moves without the other. Plain `static let` literals on purpose: that test reads them.
enum ShareConstants {
  static let appGroup = "group.org.myfreeapps.myquicklist"

  /// Where things sit in the App Group container: <container>/owner-id, <container>/inbox/tmp, <container>/inbox/v1.
  static let ownerFile = "owner-id"
  static let inboxDirectory = "inbox"
  static let v1Directory = "v1"
  static let tmpDirectory = "tmp"
  static let fileSuffix = ".json"

  static let captureVersion = 1

  /// The longest note the server takes, counted in UTF-16 units (never `String.count`).
  static let textMaxUTF16 = 10_000

  /// Notes waiting in inbox/v1 before the writers refuse another one, so a runaway writer can't fill the phone. Equal to
  /// SHARED_INBOX_MAX_FILES_PER_RUN: one import run can always take every waiting file.
  static let pendingFilesMax = 200

  static let maxPhotos = 5
  /// The longest side a photo is shrunk to before it is read, to stay inside the extension's memory limit.
  static let maxPhotoPixels = 3_072

  /// The fields of a note file.
  enum Field {
    static let version = "v"
    static let clientId = "client_id"
    static let capturedAt = "captured_at"
    static let ownerId = "ownerId"
    static let text = "text"
  }

  /// The fields of the owner-id file.
  enum OwnerField {
    static let ownerId = "ownerId"
    static let account = "account"
  }
}
