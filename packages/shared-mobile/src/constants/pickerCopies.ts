/** The cache folder Expo's document picker puts the copy it hands the app in. */
export const PICKER_CACHE_DIRECTORY = "DocumentPicker";

/** The app's tmp folder on iOS, from its cache folder (Library/Caches). expo-file-system has no path for it. */
export const IOS_TMP_FROM_CACHE = "../../tmp";

/** After the bundle id, the folder in tmp where iOS's document picker leaves its copy of each chosen file. */
export const IOS_PICKER_INBOX_SUFFIX = "-Inbox";
