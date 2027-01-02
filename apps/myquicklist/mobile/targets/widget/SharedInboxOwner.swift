import Foundation

/// Who is signed in on this phone, as the app wrote it to the owner-id file.
struct SharedInboxOwner {
  let ownerId: String
  let account: String

  /// Nil for an empty, cut-short or foreign file: the same reading as parseSharedInboxOwner.ts.
  init?(fileContents data: Data) {
    guard
      let object = try? JSONSerialization.jsonObject(with: data),
      let fields = object as? [String: Any],
      let ownerId = fields[ShareConstants.OwnerField.ownerId] as? String, !ownerId.isEmpty,
      let account = fields[ShareConstants.OwnerField.account] as? String, !account.isEmpty
    else { return nil }
    self.ownerId = ownerId
    self.account = account
  }
}
