/** What reading a file from the drop box gave. */
export type SharedInboxRead = { kind: "text"; text: string } | { kind: "too_large" };

/**
 * The App Group container, as the importer sees it: sharedInbox.ts supplies it on the phone and tests supply it in
 * memory. Every method throws when the phone won't do it, which is never a reason to delete anything.
 */
export interface SharedInboxStorage {
  /** The id the app wrote for the signed-in account, or null if there is none. */
  readOwnerId: () => Promise<string | null>;
  writeOwnerId: (ownerId: string) => Promise<void>;
  deleteOwnerId: () => Promise<void>;
  /** File names waiting in the drop box, oldest first when the phone can say. */
  listFiles: () => Promise<string[]>;
  /** A file's text, or "too_large" for one over maxBytes, which is never read into memory. */
  readFile: (name: string, maxBytes: number) => Promise<SharedInboxRead>;
  /** Deletes a file; one already gone is fine. */
  removeFile: (name: string) => Promise<void>;
  /** Deletes every file in the drop box, including any half-written one the extension left. */
  clearInbox: () => Promise<void>;
}
