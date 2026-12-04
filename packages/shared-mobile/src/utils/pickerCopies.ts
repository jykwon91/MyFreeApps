import * as Application from "expo-application";
import { Directory, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { IOS_PICKER_INBOX_SUFFIX, IOS_TMP_FROM_CACHE, PICKED_FILE_CLEANUP_ERROR_CODE, PICKER_CACHE_DIRECTORY } from "../constants/pickerCopies";
import { reportClientError } from "../errorReporting/errorReporter";
import { clearFolder } from "./clearFolder";
import { discardFile } from "./discardFile";

/**
 * iOS's document picker copies each chosen file into the app's tmp folder before the app hears of it.
 * Expo copies that into the cache and hands back its own copy, so nothing else ever removes iOS's.
 */
export function clearPickerInbox(): void {
  if (Platform.OS !== "ios") return;
  const { applicationId } = Application;
  if (!applicationId) {
    reportClientError({ description: "Couldn't find iOS's copies of picked files", error: new Error("The app has no bundle id"), code: PICKED_FILE_CLEANUP_ERROR_CODE });
    return;
  }
  clearFolder(new Directory(Paths.cache, `${IOS_TMP_FROM_CACHE}/${applicationId}${IOS_PICKER_INBOX_SUFFIX}`), PICKED_FILE_CLEANUP_ERROR_CODE);
}

/**
 * Removes the app's copy of a picked file once it's finished with. Never throws, so a sent file can't
 * look unsent: a copy that won't delete is reported and left for the next launch.
 */
export function releasePickedFile(uri: string): void {
  try {
    discardFile(uri);
  } catch (error) {
    reportClientError({ description: "Couldn't remove a picked file", error, code: PICKED_FILE_CLEANUP_ERROR_CODE });
  }
}

/**
 * For picked documents left behind, such as when the app was killed with one chosen. Apps call it at
 * launch and when the account leaves the phone, never while a screen may still be holding a picked file.
 */
export function clearPickerCopies(): void {
  clearPickerInbox();
  clearFolder(new Directory(Paths.cache, PICKER_CACHE_DIRECTORY), PICKED_FILE_CLEANUP_ERROR_CODE);
}
