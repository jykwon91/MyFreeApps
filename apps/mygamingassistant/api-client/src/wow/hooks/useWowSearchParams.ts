import { getWowPlatform } from "../lib/platform/wowPlatform";
import type { WowSearchParams } from "../types/platform/wowSearchParams";

/** The page's query and its setter, from whichever app this runs in. The platform is set once, so the hook never changes. */
export function useWowSearchParams(): WowSearchParams {
  return getWowPlatform().useSearchParams();
}
