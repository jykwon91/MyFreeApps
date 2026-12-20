import { reportClientError } from "@platform/mobile";
import type { ClientItemFile } from "@mygamingassistant/api-client/wow/types/clientItemFile";
import type { GearFactsFile } from "@mygamingassistant/api-client/wow/types/gearFactsFile";
import type { GearSourcesFile } from "@mygamingassistant/api-client/wow/types/gearSourcesFile";
import type { WowPlatform } from "@mygamingassistant/api-client/wow/types/platform/wowPlatform";
import { WOW_STORAGE_FILE } from "../../constants/wowPlatform";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";
import { savedPrices } from "../savedPrices";
import { createFileStorage } from "./createFileStorage";
import { phoneToasts } from "./phoneToastSink";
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
    items: async () => (await import("@mygamingassistant/api-client/wow/data/items/items.json")).default as unknown as ClientItemFile,
    // The Recipes screen files each recipe under its item category.
    itemCategories: () => import("@mygamingassistant/api-client/wow/data/items/itemCategories.json").then((file) => file.default),
    gearFacts: async () => (await import("@mygamingassistant/api-client/wow/data/gear/gearFacts.json")).default as unknown as GearFactsFile,
    gearSources: async () => (await import("@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json")).default as unknown as GearSourcesFile,
    walkGraph: notOnPhoneYet("walk graphs"),
  },
  toast: phoneToasts,
  priceArchive: savedPrices,
  randomUuid: notOnPhoneYet("random ids"),
  turnstileSiteKey: notOnPhoneYet("human check key"),
  preloadImage: notOnPhoneYet("picture preloading"),
  reloadApp: notOnPhoneYet("app restart"),
  report: ({ code, description, detail }) =>
    reportClientError({ description, error: detail === undefined ? undefined : new Error(detail), code }),
  useSearchParams: useRouteSearchParams,
};
