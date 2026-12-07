import { NO_PRICE_ARCHIVE } from "@mygamingassistant/api-client/wow/lib/platform/noPriceArchive";
import type { WowPlatform } from "@mygamingassistant/api-client/wow/types/platform/wowPlatform";
import { WOW_STORAGE_FILE } from "../../constants/wowPlatform";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";
import { createFileStorage } from "./createFileStorage";
import { useRouteSearchParams } from "./useRouteSearchParams";

/** What the shared WoW code gets from this app. Parts no built page uses throw when called. */
export const phoneWowPlatform: WowPlatform = {
  storage: createFileStorage(WOW_STORAGE_FILE),
  visitStorage: {
    read: notOnPhoneYet("visit storage"),
    write: notOnPhoneYet("visit storage"),
    remove: notOnPhoneYet("visit storage"),
  },
  dataFiles: {
    items: notOnPhoneYet("item data"),
    itemCategories: notOnPhoneYet("item category data"),
    gearFacts: notOnPhoneYet("gear data"),
    gearSources: notOnPhoneYet("gear source data"),
    walkGraph: notOnPhoneYet("walk graphs"),
  },
  toast: { success: notOnPhoneYet("messages"), error: notOnPhoneYet("messages") },
  priceArchive: NO_PRICE_ARCHIVE,
  randomUuid: notOnPhoneYet("random ids"),
  turnstileSiteKey: notOnPhoneYet("human check key"),
  preloadImage: notOnPhoneYet("picture preloading"),
  reloadApp: notOnPhoneYet("app restart"),
  useSearchParams: useRouteSearchParams,
};
