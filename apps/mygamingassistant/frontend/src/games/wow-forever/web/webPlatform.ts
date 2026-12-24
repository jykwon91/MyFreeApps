import { useLiveSearchParams } from "@platform/ui/hooks/useLiveSearchParams";
import { showError, showSuccess } from "@platform/ui/lib/toast-store";
import {
  readLocalStorage,
  readSessionStorage,
  removeLocalStorage,
  removeSessionStorage,
  writeLocalStorage,
  writeSessionStorage,
} from "@platform/ui/lib/safeStorage";
import gearSourcesUrl from "@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json?url";
import gearFactsUrl from "@mygamingassistant/api-client/wow/data/gear/gearFacts.json?url";
import itemCategoriesUrl from "@mygamingassistant/api-client/wow/data/items/itemCategories.json?url";
import itemsUrl from "@mygamingassistant/api-client/wow/data/items/items.json?url";
import { turnstileSiteKey } from "@/games/wow-forever/lib/humanCheckAvailability";
import { NO_PRICE_ARCHIVE } from "@mygamingassistant/api-client/wow/lib/platform/noPriceArchive";
import type { WowPlatform } from "@mygamingassistant/api-client/wow/types/platform/wowPlatform";
import { useRefetchOnFocus } from "@/games/wow-forever/hooks/featureRequests/useRefetchOnFocus";
import { fetchJsonFile } from "@/games/wow-forever/web/fetchJsonFile";
import { fetchWalkFile } from "@/games/wow-forever/web/fetchWalkFile";
import { webPreloadImage } from "@/games/wow-forever/web/webPreloadImage";
import { webRandomUuid } from "@/games/wow-forever/web/webRandomUuid";

/** The website: localStorage, sessionStorage for the visit, the address bar, and the big data files as hashed same-origin assets (they work in the Discord Activity). */
export const webPlatform: WowPlatform = {
  storage: {
    read: readLocalStorage,
    write: writeLocalStorage,
    remove: removeLocalStorage,
    subscribe(listener) {
      const onStorage = (event: StorageEvent) => listener(event.key);
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    },
  },
  visitStorage: {
    read: readSessionStorage,
    write: writeSessionStorage,
    remove: removeSessionStorage,
  },
  dataFiles: {
    items: () => fetchJsonFile(itemsUrl),
    itemCategories: () => fetchJsonFile(itemCategoriesUrl),
    gearFacts: () => fetchJsonFile(gearFactsUrl),
    gearSources: () => fetchJsonFile(gearSourcesUrl),
    walkGraph: fetchWalkFile,
    walkGraphDeadlineMs: null,
  },
  toast: { success: showSuccess, error: showError },
  priceArchive: NO_PRICE_ARCHIVE,
  randomUuid: webRandomUuid,
  turnstileSiteKey,
  preloadImage: webPreloadImage,
  reloadApp: () => window.location.reload(),
  report: ({ code, description, detail }) => console.warn(code, description, detail),
  useSearchParams: useLiveSearchParams,
  useRefetchOnFocus,
};
