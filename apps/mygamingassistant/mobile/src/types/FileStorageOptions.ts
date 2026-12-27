export interface FileStorageOptions {
  /** Told of a save that failed, so a screen can say the value won't last. */
  onWriteFailed?: () => void;
  /** What the store holds, in the words of what is reported ("WoW settings"). */
  label?: string;
  /** The prefix of the reported error codes (`<code>_write_failed`). */
  code?: string;
}
