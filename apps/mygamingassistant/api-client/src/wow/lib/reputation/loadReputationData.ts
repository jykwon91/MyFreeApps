import { loadGearData } from "../../gear/gearDataLoader";
import type { ReputationLoaded } from "../../types/reputation/reputationLoaded";
import { loadClientItems } from "../clientItemsLoader";
import { loadReputation } from "./loadReputation";

/** The reputation rewards, the item list and the Equip-spell stats (for "good for your class"), loaded together. */
export async function loadReputationData(): Promise<ReputationLoaded> {
  const [data, items, gear] = await Promise.all([loadReputation(), loadClientItems(), loadGearData()]);
  return { data, items, equipStats: gear.equipStats };
}
