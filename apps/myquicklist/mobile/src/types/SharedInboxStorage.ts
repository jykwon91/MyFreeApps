import type { SharedInboxFile } from "./SharedInboxFile";

/** What reading a file from the drop box gave. */
export type SharedInboxRead = { kind: "text"; text: string } | { kind: "too_large" };

/**
 * The App Group container, as the importer sees it: sharedInbox.ts supplies it on the phone and tests supply it in
 * memory. Every method throws when the phone won't do it, which is never a reason to delete anything.
 */
export interface SharedInboxStorage {
  /** The owner-id file's text, or null if there is none. */
  readOwnerFile: () => Promise<string | null>;
  writeOwnerFile: (content: string) => Promise<void>;
  deleteOwnerFile: () => Promise<void>;
  /** The files waiting in the drop box, in no particular order. */
  listFiles: () => Promise<SharedInboxFile[]>;
  /** A file's text, or "too_large" for one over maxBytes, which is never read into memory. */
  readFile: (name: string, maxBytes: number) => Promise<SharedInboxRead>;
  /** Deletes a file; one already gone is fine. */
  removeFile: (name: string) => Promise<void>;
  /** Deletes every file in the drop box, including any half-written one the extension left. */
  clearInbox: () => Promise<void>;
}
