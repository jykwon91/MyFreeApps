import type { WowStorage } from "@mygamingassistant/api-client/wow/types/platform/wowStorage";
import { reportClientError } from "@platform/mobile";
import { type Directory, File, Paths } from "expo-file-system";
import { WOW_STORAGE_CODE, WOW_STORAGE_LABEL, WOW_STORAGE_TEMPORARY_SUFFIX, WOW_STORAGE_UNREADABLE_SUFFIX } from "../../constants/wowPlatform";
import type { FileStorageOptions } from "../../types/FileStorageOptions";
import { parseStoredTexts } from "../../utils/parseStoredTexts";

/**
 * The WoW pages' saved values, in one file (in the app's documents unless `folder` says otherwise), read and written synchronously as the shared code
 * needs. It's read once; after that the copy in memory is the truth, since nothing else writes the file. Nothing here
 * throws: a value that can't be written lasts until the app closes, and a file that can't be read counts as empty.
 * Both are reported, and `onWriteFailed` (when given) hears of a write that failed, so a screen can say the value won't last; `label` and `code` name the store in what is reported (the WoW settings by default).
 *
 * A save writes a temporary file and then moves it over the saved one. The move replaces the old file by deleting it first, so
 * a crash between the two leaves only the temporary file, which is complete: a read with no saved file uses it. A file that can't
 * be read is moved aside (to `<name>.unreadable`, or a numbered name if that is taken) before anything is saved, and the
 * temporary file is tried next. If one can't be moved aside, nothing is saved this session, so the first save never overwrites it.
 */
export function createFileStorage(fileName: string, folder: Directory | string = Paths.document, { onWriteFailed, label = WOW_STORAGE_LABEL, code = WOW_STORAGE_CODE }: FileStorageOptions = {}): WowStorage {
  let texts: Map<string, string> | null = null;
  let canSave = true;
  const saved = () => new File(folder, fileName);
  const temporary = () => new File(folder, `${fileName}${WOW_STORAGE_TEMPORARY_SUFFIX}`);

  function load(): Map<string, string> {
    if (texts) return texts;
    texts = new Map();
    for (const file of [saved(), temporary()]) {
      if (!file.exists) continue;
      try {
        texts = parseStoredTexts(file.textSync());
        break;
      } catch (error) {
        reportClientError({ description: `Couldn't read the saved ${label}`, error, code: `${code}_read_failed` });
        if (!setAside(file)) canSave = false;
      }
    }
    return texts;
  }

  /** Whether the unreadable file is out of the way of a save. */
  function setAside(file: File): boolean {
    try {
      const aside = new File(folder, `${fileName}${WOW_STORAGE_UNREADABLE_SUFFIX}`);
      file.moveSync(aside.exists ? new File(folder, `${fileName}${WOW_STORAGE_UNREADABLE_SUFFIX}-${Date.now()}`) : aside);
      return true;
    } catch (error) {
      reportClientError({ description: `Couldn't set the unreadable ${label} aside`, error, code: `${code}_set_aside_failed` });
      return false;
    }
  }

  function save(next: Map<string, string>): void {
    if (!canSave) {
      onWriteFailed?.();
      return;
    }
    try {
      const staging = temporary();
      staging.writeSync(JSON.stringify(Object.fromEntries(next)));
      staging.moveSync(saved(), { overwrite: true });
    } catch (error) {
      reportClientError({ description: `Couldn't save the ${label} for next time`, error, code: `${code}_write_failed` });
      onWriteFailed?.();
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
