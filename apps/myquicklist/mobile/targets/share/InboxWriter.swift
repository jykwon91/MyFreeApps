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
    try data.write(to: staged, options: [.completeFileProtection])
    do {
      try Self.excludeFromBackup(staged)
      // The same note saved again (a retry after a failure) replaces its earlier file.
      if manager.fileExists(atPath: destination.path) { try manager.removeItem(at: destination) }
      try manager.moveItem(at: staged, to: destination)
    } catch {
      // Nothing half-written stays behind in tmp.
      try? manager.removeItem(at: staged)
      throw error
    }
  }

  private static func excludeFromBackup(_ url: URL) throws {
    var target = url
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try target.setResourceValues(values)
  }
}
