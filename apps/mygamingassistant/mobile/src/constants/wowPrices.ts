/** One auction house's last answer, kept on the phone in its own file in the cache folder (out of backups, and rebuilt by the next load). */
export const SAVED_PRICES_KEY = "mga.wowForever.prices.saved";
export const SAVED_PRICES_VERSION = 1;
/**
 * The most a saved house may take in its file, escaping included: twice a real answer (the PvP Alliance house,
 * 363,642 characters on 2026-12-07). A larger one isn't kept, since every save rewrites the whole file.
 */
export const SAVED_PRICES_MAX_CHARS = 730_000;
/** "updated 3 hours ago" re-reads the clock this often. */
export const PRICE_CREDIT_CLOCK_MS = 60_000;

export const PRICE_MESSAGES = {
  loading: "Loading auction prices",
  loadingRefresh: "Checking whether prices can be refreshed",
  savedChecking: "Saved on this phone · checking for newer prices…",
  failedSaved: "Couldn't check for newer prices. These are the ones saved on this phone.",
  failedLive: "Couldn't check for newer prices. These are the ones last loaded.",
  retry: "Try again",
  noPrice: "No auction price",
  each: "each",
  forCount: (count: number) => `for ${count}`,
} as const;

export const PRICE_TEST_IDS = {
  skeleton: "wow-price-skeleton",
  credit: "wow-price-credit",
  savedNote: "wow-price-saved-note",
  failed: "wow-price-failed",
  refresh: "wow-price-refresh",
  refreshSkeleton: "wow-price-refresh-skeleton",
  value: "wow-price-value",
} as const;
