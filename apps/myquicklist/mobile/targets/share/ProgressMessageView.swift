import SwiftUI

/// The spinner while photos are read.
struct ProgressMessageView: View {
  let message: String

  var body: some View {
    VStack(spacing: 16) {
      ProgressView()
        .controlSize(.large)
      Text(message)
        .font(.headline)
        .multilineTextAlignment(.center)
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .combine)
  }
}
