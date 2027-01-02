import Foundation

/// Puts one note in the drop box: written whole into inbox/tmp, then renamed into inbox/v1, so the app never sees half a file.
struct InboxWriter {
  /// How iOS encrypts a note at rest. `complete` (the default: the Share extension only runs while the phone is unlocked)
  /// makes it unreadable, and a new file impossible to create, while the phone is locked. The widget's Jot control can run
  /// from the Lock Screen, so it uses `completeUnlessOpen`: a new file can be written while locked, and once closed it
  /// can't be read again until the phone is unlocked.
  enum Protection {
    case complete
    case completeUnlessOpen

    var writingOption: Data.WritingOptions {
      switch self {
      case .complete: return .completeFileProtection
      case .completeUnlessOpen: return .completeFileProtectionUnlessOpen
      }
    }
  }

  let container: InboxContainer
  var protection: Protection = .complete

  func write(_ capture: SharedCapture) throws {
    let data = try capture.jsonData()
    let manager = FileManager.default
    for directory in [container.inbox, container.tmp, container.v1] {
      // A directory holds only random file names, and is readable after the first unlock since boot, so the widget can
      // create it on a locked phone. The notes inside keep their own, stricter protection.
      try manager.createDirectory(
        at: directory,
        withIntermediateDirectories: true,
        attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
      )
      try Self.excludeFromBackup(directory)
    }
    let staged = container.tmp.appendingPathComponent(capture.fileName)
    let destination = container.v1.appendingPathComponent(capture.fileName)
    // Refuse a new note when the app has yet to import this many. The same note saved again replaces its file, so it
    // is never refused. (The app imports oldest first, up to the same number per run, so what waits is never lost.)
    if !manager.fileExists(atPath: destination.path), try pendingFileCount(in: container.v1, manager: manager) >= ShareConstants.pendingFilesMax {
      throw ShareError.inboxFull
    }
    Self.removeStaleStagedFiles(in: container.tmp, except: staged, manager: manager)
    do {
      try data.write(to: staged, options: [protection.writingOption])
      try Self.excludeFromBackup(staged)
      // The same note saved again (a retry after a failure) replaces its earlier file.
      if manager.fileExists(atPath: destination.path) { try manager.removeItem(at: destination) }
      try manager.moveItem(at: staged, to: destination)
    } catch {
      // Nothing half-written (a full disk) stays behind in tmp.
      try? manager.removeItem(at: staged)
      throw error
    }
  }

  private func pendingFileCount(in directory: URL, manager: FileManager) throws -> Int {
    try manager.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "json" }
      .count
  }

  /// A write cut short (the extension was killed) leaves a file in tmp that nothing else clears until sign-out. The
  /// app never reads tmp, so anything over a minute old is safe to remove; the file being written now is kept.
  private static func removeStaleStagedFiles(in directory: URL, except current: URL, manager: FileManager) {
    let cutoff = Date().addingTimeInterval(-staleAfter)
    let keys: [URLResourceKey] = [.contentModificationDateKey]
    let files = (try? manager.contentsOfDirectory(at: directory, includingPropertiesForKeys: keys)) ?? []
    for file in files where file != current {
      let modified = (try? file.resourceValues(forKeys: Set(keys)))?.contentModificationDate ?? .distantPast
      if modified < cutoff { try? manager.removeItem(at: file) }
    }
  }

  private static let staleAfter: TimeInterval = 60

  private static func excludeFromBackup(_ url: URL) throws {
    var target = url
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try target.setResourceValues(values)
  }
}
