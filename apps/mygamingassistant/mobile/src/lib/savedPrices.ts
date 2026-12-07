import type { PriceArchive } from "@mygamingassistant/api-client/wow/types/platform/priceArchive";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import { reportClientError } from "@platform/mobile";
import { Paths } from "expo-file-system";
import { SAVED_PRICES_MAX_CHARS, SAVED_PRICES_VERSION } from "../constants/wowPrices";
import type { SavedPrices } from "../types/SavedPrices";
import { appBuildId } from "../utils/appBuildId";
import { isNewerSnapshot } from "../utils/isNewerSnapshot";
import { parseSavedPrices } from "../utils/parseSavedPrices";
import { createTextFile, type TextFile } from "./wowPlatform/createTextFile";

interface SavedHouse {
  file: TextFile;
  /** What is saved, parsed once: every row of a list reads it, and the price mapper keys on this very object. */
  kept: SavedPrices | null;
  /** The snapshot too big to keep, so it is neither measured nor reported again. */
  tooBig: string | null;
}

const houses = new Map<string, SavedHouse>();

function houseOf(house: PriceHouse): SavedHouse {
  const id = `${house.server}-${house.faction}`;
  const known = houses.get(id);
  if (known) return known;
  const file = createTextFile(Paths.cache, `wow-saved-prices-${id}.json`, "auction prices");
  const created: SavedHouse = { file, kept: parseSavedPrices(file.read(), appBuildId(), house), tooBig: null };
  houses.set(id, created);
  return created;
}

/**
 * The last price answer per auction house, one file each. A snapshot is written once, when Blizzard's `source_updated_at`
 * is a newer one than the saved one. One larger than the limit isn't kept (the older one stays) and is reported once.
 * Nothing here throws, and reads give the same object until a new snapshot is kept. The live answer of the snapshot
 * already saved replaces the parsed copy in memory, so one object (and one mapped set) serves the house.
 */
export const savedPrices: PriceArchive = {
  read: (house) => houseOf(house).kept?.response ?? null,
  save(house, response) {
    const entry = houseOf(house);
    const stamp = response.source_updated_at;
    const keptStamp = entry.kept?.response.source_updated_at ?? null;
    if (entry.kept && stamp !== null && stamp === keptStamp) {
      entry.kept = { ...entry.kept, response };
      return;
    }
    if (!isNewerSnapshot(stamp, keptStamp) || entry.tooBig === stamp) return;
    const next: SavedPrices = { version: SAVED_PRICES_VERSION, build: appBuildId(), response };
    const text = JSON.stringify(next);
    if (text.length > SAVED_PRICES_MAX_CHARS) {
      entry.tooBig = stamp;
      reportClientError({
        description: "An auction house's prices are too big to keep on the phone",
        error: new Error(`${house.server} ${house.faction}: ${text.length} characters`),
        code: "wow_prices_too_big_to_save",
      });
      return;
    }
    entry.file.write(text);
    entry.kept = next;
  },
};
