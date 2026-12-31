/** A file in the folder of held photos. */
export interface HeldPhotoEntry {
  name: string;
  /** Milliseconds since epoch, or null when the phone doesn't say. */
  modifiedAt: number | null;
}
