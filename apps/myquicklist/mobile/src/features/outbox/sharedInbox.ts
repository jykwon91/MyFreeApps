import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { SHARED_INBOX_APP_GROUP, SHARED_INBOX_PATHS } from "../../constants/sharedInbox";
import type { SharedInboxStorage } from "../../types/SharedInboxStorage";

function inboxDirectory(container: Directory, name: string): Directory {
  return new Directory(container, SHARED_INBOX_PATHS.INBOX_DIR, name);
}

function storageIn(container: Directory): SharedInboxStorage {
  const ownerFile = new File(container, SHARED_INBOX_PATHS.OWNER_FILE);
  const v1 = inboxDirectory(container, SHARED_INBOX_PATHS.INBOX_V1_DIR);
  return {
    readOwnerFile: async () => (ownerFile.exists ? ownerFile.text() : null),
    writeOwnerFile: async (content) => {
      ownerFile.create({ overwrite: true, intermediates: true });
      await ownerFile.write(content);
    },
    deleteOwnerFile: async () => {
      if (ownerFile.exists) ownerFile.delete();
    },
    listFiles: async () =>
      v1.exists ? v1.list().filter((entry): entry is File => entry instanceof File).map((file) => ({ name: file.name, modifiedAt: file.info().modificationTime ?? null })) : [],
    readFile: async (name, maxBytes) => {
      const file = new File(v1, name);
      if (file.size > maxBytes) return { kind: "too_large" };
      return { kind: "text", text: await file.text() };
    },
    removeFile: async (name) => {
      const file = new File(v1, name);
      if (file.exists) file.delete();
    },
    clearInbox: async () => {
      for (const dir of [v1, inboxDirectory(container, SHARED_INBOX_PATHS.INBOX_TMP_DIR)]) {
        // The files only: the extension renames into these folders and expects them to be there.
        if (dir.exists) for (const entry of dir.list()) if (entry instanceof File) entry.delete();
      }
    },
  };
}

/**
 * The only module that touches the App Group container: the drop box the Share extension writes notes into.
 * Null where there is none: on Android, and on an iOS build without the App Group entitlement, where expo-file-system
 * has no path for the group. The entitlement and the extension arrive with a native build; until then the app
 * imports nothing, and no drop box is ever made.
 */
export function openSharedInbox(): SharedInboxStorage | null {
  if (Platform.OS !== "ios") return null;
  const container = Paths.appleSharedContainers[SHARED_INBOX_APP_GROUP];
  return container === undefined ? null : storageIn(container);
}
