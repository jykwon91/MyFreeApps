import type { AdvisorBags } from "./advisorBags";
import type { AdvisorCraftingLog } from "./advisorCraftingLog";
import type { AdvisorData } from "./advisorData";
import type { StatWeights } from "../../data/weights/statWeights";
import type { AuctionPrices } from "../auctionPrices";
import type { CharacterQuest } from "../character/characterQuest";
import type { CharacterResponse } from "../character/characterResponse";
import type { ClientItem } from "../clientItem";
import type { GearData } from "../gearData";
import type { GearSettings } from "../gearSettings";
import type { PreBisPlan } from "../preBis/preBisPlan";

/** Everything the checks read. Null = not available, which each check reports rather than guessing. */
export interface AdvisorInput extends AdvisorData {
  character: CharacterResponse;
  /** The class, spec and faction the plan and scores are for. */
  settings: GearSettings;
  items: ReadonlyMap<number, ClientItem>;
  itemList: readonly ClientItem[];
  gear: GearData;
  score: (item: ClientItem) => number;
  weights: StatWeights;
  plan: PreBisPlan;
  prices: AuctionPrices | null;
  /** The auction house's cut of a sale. */
  cut: number;
  bags: AdvisorBags | null;
  log: AdvisorCraftingLog | null;
  quests: readonly CharacterQuest[] | null;
  /** Quest ids turned in. */
  completed: ReadonlySet<number> | null;
  /** ms. */
  now: number;
}
