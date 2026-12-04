import { decodeGearData } from "@/games/wow-forever/gear/decodeGearData";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";
import type { GearData } from "@/games/wow-forever/types/gearData";

// ~160 KB together, loaded the first time the Best gear page opens.
let pending: Promise<GearData> | null = null;

async function fetchGear(): Promise<GearData> {
  const { dataFiles } = getWowPlatform();
  const [facts, sources] = await Promise.all([dataFiles.gearFacts(), dataFiles.gearSources()]);
  return decodeGearData(facts, sources);
}

/** Gear sources and facts, loaded once. A failed load is forgotten so the next call tries again. */
export function loadGearData(): Promise<GearData> {
  if (!pending) {
    pending = fetchGear().catch((error: unknown) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
