export interface RunWriteOptions {
  /** The message to show when the write went through; none says nothing. */
  success?: () => string;
  /** Show the server's own reason when it refuses the write as invalid (422), instead of the copy's wording. */
  showServerReason?: boolean;
}
