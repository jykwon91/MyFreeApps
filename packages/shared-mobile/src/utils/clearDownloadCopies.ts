import type { Directory } from "expo-file-system";
import { clearFolder } from "./clearFolder";

/**
 * Removes a folder of downloaded copies: at launch, for one left behind when the app was killed
 * while it was open, or after a share. Failing only leaves a cache file the system clears in
 * time, so it's reported, never thrown.
 */
export function clearDownloadCopies(directory: Directory): void {
  clearFolder(directory, "download_cleanup_failed");
}
