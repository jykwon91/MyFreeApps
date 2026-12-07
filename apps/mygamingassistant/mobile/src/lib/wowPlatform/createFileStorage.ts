import type { WowStorage } from "@mygamingassistant/api-client/wow/types/platform/wowStorage";
import { reportClientError } from "@platform/mobile";
import { type Directory, File, Paths } from "expo-file-system";
import { WOW_STORAGE_TEMPORARY_SUFFIX, WOW_STORAGE_UNREADABLE_SUFFIX } from "../../constants/wowPlatform";
import { parseStoredTexts } from "../../utils/parseStoredTexts";

/**
 * The WoW pages' saved values, in one file (in the app's documents unless `folder` says otherwise), read and written synchronously as the shared code
 * needs. It's read once; after that the copy in memory is the truth, since nothing else writes the file. Nothing here
 * throws: a value that can't be written lasts until the app closes, and a file that can't be read counts as empty.
 * Both are reported.
 *
 * A save writes a temporary file and then moves it over the saved one. The move replaces the old file by deleting it first, so
 * a crash between the two leaves only the temporary file, which is complete: a read with no saved file uses it. A file that can't
 * be read is moved aside (to `<name>.unreadable`, or a numbered name if that is taken) before anything is saved. If it can't be
 * moved aside, nothing is saved this session, so the first save never overwrites it.
 */
export function createFileStorage(fileName: string, folder: Directory | string = Paths.document): WowStorage {
  let texts: Map<string, string> | null = null;
  let canSave = true;
  const saved = () => new File(folder, fileName);
  const temporary = () => new File(folder, `${fileName}${WOW_STORAGE_TEMPORARY_SUFFIX}`);

  function load(): Map<string, string> {
    if (texts) return texts;
    try {
      const source = [saved(), temporary()].find((file) => file.exists);
      texts = source ? parseStoredTexts(source.textSync()) : new Map();
    } catch (error) {
      reportClientError({ description: "Couldn't read the saved WoW settings", error, code: "wow_storage_read_failed" });
      canSave = setUnreadableAside();
      texts = new Map();
    }
    return texts;
  }

  /** Whether nothing unreadable is left where a save would overwrite it. */
  function setUnreadableAside(): boolean {
    try {
      const source = [saved(), temporary()].find((file) => file.exists);
      if (!source) return true;
      const aside = new File(folder, `${fileName}${WOW_STORAGE_UNREADABLE_SUFFIX}`);
      source.moveSync(aside.exists ? new File(folder, `${fileName}${WOW_STORAGE_UNREADABLE_SUFFIX}-${Date.now()}`) : aside);
      return true;
    } catch (error) {
      reportClientError({ description: "Couldn't set the unreadable WoW settings aside", error, code: "wow_storage_set_aside_failed" });
      return false;
    }
  }

  function save(next: Map<string, string>): void {
    if (!canSave) return;
    try {
      const staging = temporary();
      staging.writeSync(JSON.stringify(Object.fromEntries(next)));
      staging.moveSync(saved(), { overwrite: true });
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
