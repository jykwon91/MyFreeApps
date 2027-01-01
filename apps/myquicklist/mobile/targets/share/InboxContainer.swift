import Foundation

/// The App Group container: where the owner-id file is read and the drop box lives.
struct InboxContainer {
  let root: URL

  init() throws {
    guard let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: ShareConstants.appGroup) else {
      throw ShareError.containerUnavailable
    }
    self.root = url
  }

  var inbox: URL { root.appendingPathComponent(ShareConstants.inboxDirectory, isDirectory: true) }
  var v1: URL { inbox.appendingPathComponent(ShareConstants.v1Directory, isDirectory: true) }
  var tmp: URL { inbox.appendingPathComponent(ShareConstants.tmpDirectory, isDirectory: true) }

  /// Nil when nobody is signed in: no file, an empty one or one that isn't the app's.
  func readOwner() -> SharedInboxOwner? {
    guard let data = try? Data(contentsOf: root.appendingPathComponent(ShareConstants.ownerFile)) else { return nil }
    return SharedInboxOwner(fileContents: data)
  }
}
