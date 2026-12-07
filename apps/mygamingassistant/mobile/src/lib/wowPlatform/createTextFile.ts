import { reportClientError } from "@platform/mobile";
import { type Directory, File } from "expo-file-system";

/** One file's text, read and written synchronously. Nothing here throws and nothing is kept in memory: an unreadable file is empty, and a failed write is reported. */
export interface TextFile {
  read: () => string | null;
  write: (text: string) => void;
}

export function createTextFile(folder: Directory | string, fileName: string, what: string): TextFile {
  const file = new File(folder, fileName);
  return {
    read() {
      try {
        return file.exists ? file.textSync() : null;
      } catch (error) {
        reportClientError({ description: `Couldn't read the saved ${what}`, error, code: "wow_text_file_read_failed" });
        return null;
      }
    },
    write(text) {
      try {
        file.writeSync(text);
      } catch (error) {
        reportClientError({ description: `Couldn't save the ${what} for next time`, error, code: "wow_text_file_write_failed" });
      }
    },
  };
}
