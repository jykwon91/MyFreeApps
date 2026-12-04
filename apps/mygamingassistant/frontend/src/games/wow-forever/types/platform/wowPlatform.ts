import type { WowDataFiles } from "@/games/wow-forever/types/platform/wowDataFiles";
import type { WowSearchParams } from "@/games/wow-forever/types/platform/wowSearchParams";
import type { WowStorage } from "@/games/wow-forever/types/platform/wowStorage";
import type { WowToasts } from "@/games/wow-forever/types/platform/wowToasts";
import type { WowVisitStorage } from "@/games/wow-forever/types/platform/wowVisitStorage";

/** What the WoW pages need from the app they run in. */
export interface WowPlatform {
  storage: WowStorage;
  visitStorage: WowVisitStorage;
  dataFiles: WowDataFiles;
  toast: WowToasts;
  /** A random v4 UUID. */
  randomUuid: () => string;
  /** The Cloudflare Turnstile public site key built into the app; empty when it has none. */
  turnstileSiteKey: () => string;
  /** Fetches a picture ahead of showing it. */
  preloadImage: (url: string) => void;
  /** Starts the app over: the only way to retry a data module that failed to load. */
  reloadApp: () => void;
  /** A React hook. */
  useSearchParams: () => WowSearchParams;
}
