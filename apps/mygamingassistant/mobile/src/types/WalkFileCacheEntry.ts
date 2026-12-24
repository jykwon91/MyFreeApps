/** What a cached walk file was fetched with: the website's own marks of which file it was. */
export interface WalkFileValidators {
  etag: string | null;
  lastModified: string | null;
}

/** A walk file kept on the phone, as it came from the website (gzipped, as the website serves it). */
export interface WalkFileCacheEntry {
  bytes: Uint8Array;
  validators: WalkFileValidators;
}
