import Foundation

/// Puts one note in the drop box: written whole into inbox/tmp, then renamed into inbox/v1, so the app never sees half a file.
struct InboxWriter {
  let container: InboxContainer

  func write(_ capture: SharedCapture) throws {
    let data = try capture.jsonData()
    let manager = FileManager.default
    for directory in [container.inbox, container.tmp, container.v1] {
      try manager.createDirectory(
        at: directory,
        withIntermediateDirectories: true,
        attributes: [.protectionKey: FileProtectionType.complete]
      )
      try Self.excludeFromBackup(directory)
    }
    let staged = container.tmp.appendingPathComponent(capture.fileName)
    let destination = container.v1.appendingPathComponent(capture.fileName)
    Self.removeStaleStagedFiles(in: container.tmp, except: staged, manager: manager)
    do {
      try data.write(to: staged, options: [.completeFileProtection])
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
