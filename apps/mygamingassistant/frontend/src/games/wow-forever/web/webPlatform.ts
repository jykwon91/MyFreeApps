import { useLiveSearchParams } from "@platform/ui/hooks/useLiveSearchParams";
import {
  readLocalStorage,
  readSessionStorage,
  removeLocalStorage,
  writeLocalStorage,
  writeSessionStorage,
} from "@platform/ui/lib/safeStorage";
import gearSourcesUrl from "@/games/wow-forever/data/gear/classic/gearSources.json?url";
import gearFactsUrl from "@/games/wow-forever/data/gear/gearFacts.json?url";
import itemCategoriesUrl from "@/games/wow-forever/data/items/itemCategories.json?url";
import itemsUrl from "@/games/wow-forever/data/items/items.json?url";
import type { WowPlatform } from "@/games/wow-forever/types/platform/wowPlatform";
import { fetchJsonFile } from "@/games/wow-forever/web/fetchJsonFile";
import { removeSessionText } from "@/games/wow-forever/web/removeSessionText";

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
    remove: removeSessionText,
  },
  dataFiles: {
    items: () => fetchJsonFile(itemsUrl),
    itemCategories: () => fetchJsonFile(itemCategoriesUrl),
    gearFacts: () => fetchJsonFile(gearFactsUrl),
    gearSources: () => fetchJsonFile(gearSourcesUrl),
  },
  reloadApp: () => window.location.reload(),
  useSearchParams: useLiveSearchParams,
};
