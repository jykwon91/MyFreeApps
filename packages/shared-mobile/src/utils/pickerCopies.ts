import * as Application from "expo-application";
import { Directory, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { IOS_PICKER_INBOX_SUFFIX, IOS_TMP_FROM_CACHE, PICKER_CACHE_DIRECTORY } from "../constants/pickerCopies";
import { reportClientError } from "../errorReporting/errorReporter";
import { clearDownloadCopies } from "./clearDownloadCopies";
import { discardFile } from "./discardFile";

/**
 * iOS's document picker copies each chosen file into the app's tmp folder before the app hears of it.
 * Expo copies that into the cache and hands back its own copy, so nothing else ever removes iOS's.
 */
function clearPickerInbox(): void {
  if (Platform.OS !== "ios") return;
  const inbox = `${IOS_TMP_FROM_CACHE}/${Application.applicationId}${IOS_PICKER_INBOX_SUFFIX}`;
  clearDownloadCopies(new Directory(Paths.cache, inbox));
}

/** Wrap every document pick in this: once Expo has its copy, or has failed to make one, iOS's copy goes. */
export async function clearingPickerInbox<Result>(pick: () => Promise<Result>): Promise<Result> {
  try {
    return await pick();
  } finally {
    clearPickerInbox();
  }
}

/**
 * Removes the app's copy of a picked file once it's finished with. Never throws, so a sent file can't
 * look unsent: a copy that won't delete is left for clearPickerCopies.
 */
export function releasePickedFile(uri: string): void {
  try {
    discardFile(uri);
  } catch (error) {
    reportClientError({ description: "Couldn't remove a picked file", error, code: "download_cleanup_failed" });
  }
}

/**
 * For picked documents left behind, such as when the app was killed with one chosen. Apps call it at
 * launch and when the account leaves the phone, never while a screen may still be holding a picked file.
 */
export function clearPickerCopies(): void {
  clearPickerInbox();
  clearDownloadCopies(new Directory(Paths.cache, PICKER_CACHE_DIRECTORY));
}
