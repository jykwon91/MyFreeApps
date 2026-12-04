import type { Directory } from "expo-file-system";
import { reportClientError } from "../errorReporting/errorReporter";

/** Deletes a folder of files the app has finished with, if it's there. Failing is reported under `code`, never thrown. */
export function clearFolder(directory: Directory, code: string): void {
  try {
    if (directory.exists) directory.delete();
  } catch (error) {
    reportClientError({ description: `Couldn't clear the files in ${directory.uri}`, error, code });
  }
}
