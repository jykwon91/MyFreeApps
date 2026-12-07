import type { WowStorage } from "@mygamingassistant/api-client/wow/types/platform/wowStorage";
import { reportClientError } from "@platform/mobile";
import { type Directory, File, Paths } from "expo-file-system";
import { parseStoredTexts } from "../../utils/parseStoredTexts";

/**
 * The WoW pages' saved values, in one file (in the app's documents unless `folder` says otherwise), read and written synchronously as the shared code
 * needs. It's read once; after that the copy in memory is the truth, since nothing else writes the file. Nothing here
 * throws: a file that can't be read counts as empty, and a value that can't be written lasts until the app closes.
 * Both are reported.
 */
export function createFileStorage(fileName: string, folder: Directory | string = Paths.document): WowStorage {
  let texts: Map<string, string> | null = null;

  function load(): Map<string, string> {
    if (texts) return texts;
    try {
      const file = new File(folder, fileName);
      texts = file.exists ? parseStoredTexts(file.textSync()) : new Map();
    } catch (error) {
      reportClientError({ description: "Couldn't read the saved WoW settings", error, code: "wow_storage_read_failed" });
      texts = new Map();
    }
    return texts;
  }

  function save(next: Map<string, string>): void {
    try {
      new File(folder, fileName).writeSync(JSON.stringify(Object.fromEntries(next)));
    } catch (error) {
      reportClientError({ description: "Couldn't save the WoW settings for next time", error, code: "wow_storage_write_failed" });
    }
  }

  return {
    read: (key) => load().get(key) ?? null,
    write(key, value) {
      const next = load().set(key, value);
      save(next);
    },
    remove(key) {
      const next = load();
      if (next.delete(key)) save(next);
    },
    // Nothing outside the app changes the file, so there is never anything to tell.
    subscribe: () => () => undefined,
  };
}
