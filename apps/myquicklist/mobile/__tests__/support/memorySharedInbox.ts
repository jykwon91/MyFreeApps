import type { SharedInboxStorage } from "../../src/types/SharedInboxStorage";

/** What an in-memory drop box holds: it outlives a storage made over it, like the container on the phone. */
export interface MemoryDropBox {
  /** The owner-id file's text, or null when there is none. */
  ownerFile: string | null;
  /** File name to text, in the order they arrived. */
  files: Map<string, string>;
  /** File name to when it was written (ms); a file with none is undated. */
  modified: Map<string, number>;
  /** Names that can't be read (a file locked by the extension), whose delete fails, and the order of everything done. */
  unreadable: Set<string>;
  undeletable: Set<string>;
  /** Fails deleting the owner-id file. */
  ownerUndeletable: boolean;
  /** Fails listing the files (the container can't be read). */
  listFails: boolean;
  log: string[];
}

export function memoryDropBox(): MemoryDropBox {
  return { ownerFile: null, files: new Map(), modified: new Map(), unreadable: new Set(), undeletable: new Set(), ownerUndeletable: false, listFails: false, log: [] };
}

/** The owner-id file as the app writes it. */
export function ownerFileOf(ownerId: string, account: string): string {
  return JSON.stringify({ ownerId, account });
}

export function memorySharedInbox(box: MemoryDropBox): SharedInboxStorage {
  return {
    readOwnerFile: async () => box.ownerFile,
    writeOwnerFile: async (content) => {
      box.log.push("write owner");
      box.ownerFile = content;
    },
    deleteOwnerFile: async () => {
      if (box.ownerUndeletable) throw new Error("read-only");
      box.log.push("delete owner");
      box.ownerFile = null;
    },
    listFiles: async () => {
      if (box.listFails) throw new Error("container unreadable");
      return [...box.files.keys()].map((name) => ({ name, modifiedAt: box.modified.get(name) ?? null }));
    },
    readFile: async (name, maxBytes) => {
      if (box.unreadable.has(name)) throw new Error("locked");
      const text = box.files.get(name) ?? "";
      return text.length > maxBytes ? { kind: "too_large" } : { kind: "text", text };
    },
    removeFile: async (name) => {
      if (box.undeletable.has(name)) throw new Error("read-only");
      box.log.push(`remove ${name}`);
      box.files.delete(name);
    },
    clearInbox: async () => {
      box.log.push("clear files");
      box.files.clear();
    },
  };
}
