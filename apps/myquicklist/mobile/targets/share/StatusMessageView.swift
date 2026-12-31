import SwiftUI

/// An icon, a sentence and (when `showsDone`) a Done button: the screen for "nothing saved" and for "saved".
struct StatusMessageView: View {
  let systemImage: String
  let message: String
  let tint: Color
  let showsDone: Bool
  let onDone: () -> Void

  var body: some View {
    VStack(spacing: 16) {
      Image(systemName: systemImage)
        .font(.system(size: 44))
        .foregroundStyle(tint)
        .accessibilityHidden(true)
      Text(message)
        .font(.headline)
        .multilineTextAlignment(.center)
        .accessibilityAddTraits(.isStaticText)
      if showsDone {
        Button(ShareCopy.done, action: onDone)
          .buttonStyle(.borderedProminent)
          .controlSize(.large)
      }
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .contain)
  }
}
