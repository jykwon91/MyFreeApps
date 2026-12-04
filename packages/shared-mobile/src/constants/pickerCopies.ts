/** The cache folder Expo's document picker puts the copy it hands the app in. */
export const PICKER_CACHE_DIRECTORY = "DocumentPicker";

/** The app's tmp folder on iOS, from its cache folder (Library/Caches). expo-file-system has no path for it. */
export const IOS_TMP_FROM_CACHE = "../../tmp";

/**
 * After the bundle id, the folder in tmp where iOS's document picker leaves its copy of each chosen file.
 * iOS names it: if a release names it otherwise, nothing fails here, as the tests fake the folder. Only a
 * check on a simulator (pick a document, then look in the app's tmp folder) would catch that.
 */
export const IOS_PICKER_INBOX_SUFFIX = "-Inbox";

/** What a picked file that couldn't be removed is reported as. */
export const PICKED_FILE_CLEANUP_ERROR_CODE = "picked_file_cleanup_failed";
