import { reportClientError } from "@platform/mobile";
import { randomUUID } from "expo-crypto";
import type { ClientItemFile } from "@mygamingassistant/api-client/wow/types/clientItemFile";
import type { GearFactsFile } from "@mygamingassistant/api-client/wow/types/gearFactsFile";
import type { GearSourcesFile } from "@mygamingassistant/api-client/wow/types/gearSourcesFile";
import type { WowPlatform } from "@mygamingassistant/api-client/wow/types/platform/wowPlatform";
import { ASK_WALK_DEADLINE_MS, WOW_STORAGE_FILE } from "../../constants/wowPlatform";
import { TURNSTILE_SITE_KEY } from "../../constants/api";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";
import { savedPrices } from "../savedPrices";
import { createFileStorage } from "./createFileStorage";
import { createMemoryStorage } from "./createMemoryStorage";
import { loadWalkFile } from "./loadWalkFile";
import { phoneToasts } from "./phoneToastSink";
import { useRefetchOnAppActive } from "./useRefetchOnAppActive";
import { useRouteSearchParams } from "./useRouteSearchParams";

/** What the shared WoW code gets from this app. Parts no built page uses throw when called. */
export const phoneWowPlatform: WowPlatform = {
  storage: createFileStorage(WOW_STORAGE_FILE),
  // A visit is a run of the app: what the pages keep for it is forgotten when the app is closed.
  visitStorage: createMemoryStorage(),
  dataFiles: {
    items: async () => (await import("@mygamingassistant/api-client/wow/data/items/items.json")).default as unknown as ClientItemFile,
    // The Recipes screen files each recipe under its item category.
    itemCategories: () => import("@mygamingassistant/api-client/wow/data/items/itemCategories.json").then((file) => file.default),
    gearFacts: async () => (await import("@mygamingassistant/api-client/wow/data/gear/gearFacts.json")).default as unknown as GearFactsFile,
    gearSources: async () => (await import("@mygamingassistant/api-client/wow/data/gear/classic/gearSources.json")).default as unknown as GearSourcesFile,
    // Fetched from the website the first time a route needs one, then kept on the phone: none are bundled.
    walkGraph: loadWalkFile,
    walkGraphDeadlineMs: ASK_WALK_DEADLINE_MS,
  },
  toast: phoneToasts,
  priceArchive: savedPrices,
  randomUuid: randomUUID,
  turnstileSiteKey: () => TURNSTILE_SITE_KEY,
  preloadImage: notOnPhoneYet("picture preloading"),
  reloadApp: notOnPhoneYet("app restart"),
  report: ({ code, description, detail }) =>
    reportClientError({ description, error: detail === undefined ? undefined : new Error(detail), code }),
  useSearchParams: useRouteSearchParams,
  useRefetchOnFocus: useRefetchOnAppActive,
};
