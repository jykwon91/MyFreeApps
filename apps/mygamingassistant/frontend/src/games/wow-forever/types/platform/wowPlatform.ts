import type { WowDataFiles } from "@/games/wow-forever/types/platform/wowDataFiles";
import type { WowSearchParams } from "@/games/wow-forever/types/platform/wowSearchParams";
import type { WowStorage } from "@/games/wow-forever/types/platform/wowStorage";

/** What the WoW pages need from the app they run in. */
export interface WowPlatform {
  storage: WowStorage;
  dataFiles: WowDataFiles;
  /** Starts the app over: the only way to retry a data module that failed to load. */
  reloadApp: () => void;
  /** A React hook. */
  useSearchParams: () => WowSearchParams;
}
