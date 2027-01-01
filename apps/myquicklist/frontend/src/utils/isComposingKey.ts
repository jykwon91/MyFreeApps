/** Safari reports keyCode 229 (not isComposing) for the Enter that confirms an input method's text. */
const IME_PROCESS_KEY_CODE = 229;

/** Whether this key press belongs to an input method still composing text, so Enter mustn't save. */
export function isComposingKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === IME_PROCESS_KEY_CODE;
}
