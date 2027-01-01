/** The file, in the app's documents, holding what the WoW pages save on this phone. */
export const WOW_STORAGE_FILE = "wow-storage.json";

/** How the WoW settings file is named in what is reported when it can't be read or saved. */
export const WOW_STORAGE_LABEL = "WoW settings";
export const WOW_STORAGE_CODE = "wow_storage";

/** What a save is written to first, before it's moved over the saved file. */
export const WOW_STORAGE_TEMPORARY_SUFFIX = ".tmp";
/** Added to the saved file's name when it can't be read and is set aside. */
export const WOW_STORAGE_UNREADABLE_SUFFIX = ".unreadable";

/** Where a walk file is on the website, after its address. */
export const WALK_FILE_PATH = "/wow-walk";
/** How long an Ask answer waits for a walk file that isn't kept yet: a phone's first download is a few MB over mobile data. */
export const ASK_WALK_DEADLINE_MS = 4000;
/** The folder (in the app's cache) the walk files already fetched are kept in; the OS may empty it, and they are fetched again. */
export const WALK_CACHE_FOLDER = "wow-walk";
/** How long a walk file's fetch may take before it counts as failed. */
export const WALK_FETCH_TIMEOUT_MS = 30000;
/** How much of a gzipped walk file is inflated before the thread is let go, so a touch is never kept waiting for a whole continent. */
export const WALK_INFLATE_CHUNK_BYTES = 16 * 1024;
