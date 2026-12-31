import type { SharedInboxStorage } from "../../src/types/SharedInboxStorage";

/** What an in-memory drop box holds: it outlives a storage made over it, like the container on the phone. */
export interface MemoryDropBox {
  ownerId: string | null;
  /** File name to text, in the order they arrived. */
  files: Map<string, string>;
  /** Names that can't be read (a file locked by the extension), and the order of everything done. */
  unreadable: Set<string>;
  /** Names whose delete fails. */
  undeletable: Set<string>;
  log: string[];
}

export function memoryDropBox(): MemoryDropBox {
  return { ownerId: null, files: new Map(), unreadable: new Set(), undeletable: new Set(), log: [] };
}

export function memorySharedInbox(box: MemoryDropBox): SharedInboxStorage {
  return {
    readOwnerId: async () => box.ownerId,
    writeOwnerId: async (ownerId) => {
      box.log.push("write owner");
      box.ownerId = ownerId;
    },
    deleteOwnerId: async () => {
      box.log.push("delete owner");
      box.ownerId = null;
    },
    listFiles: async () => [...box.files.keys()],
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
