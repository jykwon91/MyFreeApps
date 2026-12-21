export interface AnnouncementOptions {
  /**
   * Leave unsaid the message the component first shows, and read only later changes, the way an
   * Android live region behaves. For a line that is simply there when a screen opens, like a count under a list.
   */
  onChangeOnly?: boolean;
  /** Read a message only once it has stayed the same this long, for one that changes with every letter typed. */
  delayMs?: number;
  /** Read the same message again when this changes: for an event that says the same words each time it happens, such as a repeated action. */
  repeatKey?: number;
}
