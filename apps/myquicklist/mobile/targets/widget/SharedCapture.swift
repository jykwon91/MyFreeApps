import Foundation

/// One note file, version 1: what parseSharedCapture.ts reads.
struct SharedCapture {
  let clientId: String
  let capturedAt: Date
  let ownerId: String
  let text: String

  var fileName: String { clientId + ShareConstants.fileSuffix }

  func jsonData() throws -> Data {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let fields: [String: Any] = [
      ShareConstants.Field.version: ShareConstants.captureVersion,
      ShareConstants.Field.clientId: clientId,
      ShareConstants.Field.capturedAt: formatter.string(from: capturedAt),
      ShareConstants.Field.ownerId: ownerId,
      ShareConstants.Field.text: text,
    ]
    guard JSONSerialization.isValidJSONObject(fields) else { throw ShareError.encodingFailed }
    return try JSONSerialization.data(withJSONObject: fields, options: [.withoutEscapingSlashes])
  }
}
