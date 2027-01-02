import SwiftUI

/// The words to save, in a box the owner can edit, with the count against the limit.
struct NoteEditorView: View {
  @ObservedObject var model: ShareModel
  @FocusState private var focused: Bool

  private var usedText: String { model.usedUnits.formatted() }
  private var maxText: String { ShareConstants.textMaxUTF16.formatted() }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      TextEditor(text: $model.text)
        .focused($focused)
        .font(.body)
        .scrollContentBackground(.hidden)
        .padding(8)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 10))
        .accessibilityLabel(ShareCopy.editorLabel)
        .onChange(of: model.text) { model.textChanged() }

      Text(ShareCopy.counter(used: usedText, max: maxText))
        .font(.footnote.monospacedDigit())
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .accessibilityLabel(ShareCopy.counterSpoken(used: usedText, max: maxText))

      if model.wasCut {
        Text(ShareCopy.tooLong)
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
      if model.saveFailed { failureBanner }
    }
    .padding()
    .onAppear { focused = model.focusesEditor }
  }

  @ViewBuilder private var failureButtons: some View {
    Button(ShareCopy.copy) { model.copyText() }
      .buttonStyle(.bordered)
      .controlSize(.large)
    Button(ShareCopy.done) { model.done() }
      .buttonStyle(.bordered)
      .controlSize(.large)
  }

  private var failureBanner: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(model.failureMessage)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(.red)
      ViewThatFits(in: .horizontal) {
        HStack { failureButtons }
        VStack(alignment: .leading) { failureButtons }
      }
    }
    .accessibilityElement(children: .contain)
  }
}
