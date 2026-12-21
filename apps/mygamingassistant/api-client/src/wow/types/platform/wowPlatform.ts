import type { PriceArchive } from "./priceArchive";
import type { WowDataFiles } from "./wowDataFiles";
import type { WowSearchParams } from "./wowSearchParams";
import type { WowProblem } from "./wowProblem";
import type { WowStorage } from "./wowStorage";
import type { WowToasts } from "./wowToasts";
import type { WowVisitStorage } from "./wowVisitStorage";

/** What the WoW pages need from the app they run in. */
export interface WowPlatform {
  storage: WowStorage;
  visitStorage: WowVisitStorage;
  dataFiles: WowDataFiles;
  toast: WowToasts;
  /** The last price answer per auction house, kept on the device. */
  priceArchive: PriceArchive;
  /** A random v4 UUID. */
  randomUuid: () => string;
  /** The Cloudflare Turnstile public site key built into the app; empty when it has none. */
  turnstileSiteKey: () => string;
  /** Fetches a picture ahead of showing it. */
  preloadImage: (url: string) => void;
  /** Starts the app over: the only way to retry a data module that failed to load. */
  reloadApp: () => void;
  /** Tells the app about a failure it handled (a list too big to save), to log or send. */
  report: (problem: WowProblem) => void;
  /** A React hook. */
  useSearchParams: () => WowSearchParams;
  /** A React hook: calls `refetch` when the player comes back to the page (the tab, the app), while `enabled`. */
  useRefetchOnFocus: (refetch: () => void, enabled: boolean) => void;
}
