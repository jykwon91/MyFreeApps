import type { PhotoEncoding } from "@platform/mobile";

/**
 * How a photo is re-encoded on the phone before it waits to be sent: a JPEG with no metadata (so no place it was taken),
 * a little larger than the server's big size (1600 px), which re-encodes it again.
 */
export const PHOTO_ENCODING: PhotoEncoding = { longestSide: 1_600, quality: 0.8 };

/** Under the app's documents folder, not the cache: a photo waiting to sync must outlive the system clearing the cache. */
export const PHOTO_DIRECTORY = "food-log-photos";

export const PHOTO_MIME_TYPE = "image/jpeg";

/** Said to the picker so it hands back no photo's metadata. */
export const PICKER_KEEPS_METADATA = false;

/** A held photo no row refers to is only swept once it is this old (a week): a photo in a form still open, or on a phone that was off, is never taken. */
export const PHOTO_SWEEP_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** The visible ✕ on an attached photo is small; the touchable around it is a full touch target. */
export const REMOVE_BADGE_SIZE = 24;
