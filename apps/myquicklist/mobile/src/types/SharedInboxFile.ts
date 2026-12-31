/** A file waiting in the drop box. */
export interface SharedInboxFile {
  name: string;
  /** When the file was last written, in milliseconds since 1970, or null if the phone can't say. */
  modifiedAt: number | null;
}
