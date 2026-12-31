import Foundation
import UniformTypeIdentifiers
import Vision

/// Reads the words in one photo on the phone. The photo is never written anywhere by this code: it is shrunk as it is
/// decoded from the file the system hands over, read by Vision and dropped. Only the text comes back.
enum PhotoTextReader {
  /// The photo's text, top to bottom; empty when it has none. Throws only when the photo can't be opened.
  static func text(in provider: NSItemProvider) async throws -> String {
    guard let image = try await thumbnail(of: provider) else { throw ShareError.encodingFailed }
    return try await recognizeOffMain(image)
  }

  /// Vision is slow work: it runs on its own queue, never on the main actor that draws the screen. Vision and ImageIO
  /// autorelease their buffers; the pool is drained per photo so five photos never pile up in memory.
  private static let queue = DispatchQueue(label: "org.myfreeapps.myquicklist.share.vision", qos: .userInitiated)

  private static func recognizeOffMain(_ image: CGImage) async throws -> String {
    try await withCheckedThrowingContinuation { continuation in
      queue.async {
        continuation.resume(with: Result { try autoreleasepool { try recognize(image) } })
      }
    }
  }

  private static func thumbnail(of provider: NSItemProvider) async throws -> CGImage? {
    try await withCheckedThrowingContinuation { continuation in
      _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
        // The file is the system's and only exists inside this closure, so the shrinking happens here.
        if let url {
          continuation.resume(returning: autoreleasepool { ImageThumbnail.make(from: url, maxPixels: ShareConstants.maxPhotoPixels) })
        } else {
          continuation.resume(throwing: error ?? ShareError.encodingFailed)
        }
      }
    }
  }

  private static func recognize(_ image: CGImage) throws -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.automaticallyDetectsLanguage = true
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    return lines.joined(separator: "\n")
  }
}
