/** A button on a toast, such as "Undo". Pressing it runs `onPress` and dismisses the toast. */
export interface ToastAction {
  label: string;
  onPress: () => void;
  /** What pressing it does, for screen readers. */
  accessibilityHint?: string;
  /**
   * When the toast goes without its button being pressed: it timed out, its close button was pressed,
   * another toast replaced it, or `dismissToast` hid it. For work the button could still undo, such as a
   * delete held back for Undo. With a screen reader on, an action toast never times out (WCAG 2.2.1),
   * so this waits for the person rather than a clock.
   */
  onDismiss?: () => void;
}
