import SwiftUI

/// The extension's screen: the editor, the spinner, or a one-line result.
struct ShareView: View {
  @ObservedObject var model: ShareModel

  var body: some View {
    NavigationStack {
      content
        .navigationTitle(ShareCopy.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          if model.showsEditorActions {
            ToolbarItem(placement: .cancellationAction) {
              Button(ShareCopy.cancel) { model.cancel() }
            }
            ToolbarItem(placement: .confirmationAction) {
              Button(ShareCopy.save) { model.save() }
                .disabled(!model.canSave)
            }
          }
        }
    }
    .task { model.start() }
  }

  @ViewBuilder
  private var content: some View {
    switch model.phase {
    case .loading(let message):
      ProgressMessageView(message: message)
    case .editing:
      NoteEditorView(model: model)
    case .noText(let message):
      result("text.magnifyingglass", message)
    case .signedOut:
      result("person.crop.circle.badge.exclamationmark", ShareCopy.signedOut)
    case .cannotSave:
      result("exclamationmark.triangle", ShareCopy.cannotSave)
    case .unsupported:
      result("exclamationmark.triangle", ShareCopy.unsupported)
    case .saved:
      StatusMessageView(systemImage: "checkmark.circle.fill", message: ShareCopy.saved, tint: .green, showsDone: false) {}
    }
  }

  private func result(_ systemImage: String, _ message: String) -> some View {
    StatusMessageView(systemImage: systemImage, message: message, tint: .secondary, showsDone: true) { model.done() }
  }
}
