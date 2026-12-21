import type { InstanceInfo } from "../itemPages/instanceInfo";
import type { PreBisWorld } from "./preBisWorld";
import type { PreBisEnchantSlot } from "./preBisEnchantSlot";
import type { PreBisEnchant } from "./preBisEnchant";
import type { PreBisQuestStep } from "./preBisQuestStep";
import type { PreBisSlot } from "./preBisSlot";
import type { PreBisWay } from "./preBisWay";

/** Everything the pre-BiS page shows, before the player's "I have it" ticks. */
export interface PreBisPlan {
  slots: readonly PreBisSlot[];
  enchants: readonly PreBisEnchantSlot[];
  oils: readonly PreBisEnchant[];
  /** Quest id -> its chain, earliest first, ending with the quest itself. */
  chains: ReadonlyMap<number, readonly PreBisQuestStep[]>;
  /** Recipe item id of a crafted pick -> its name and ways, keyed by the crafted item's id. */
  patterns: ReadonlyMap<number, { itemId: number; name: string; ways: readonly PreBisWay[] }>;
  /** Pick item id -> the other picks that are choices of the same quest reward. */
  clashes: ReadonlyMap<number, readonly string[]>;
  instances: ReadonlyMap<number, InstanceInfo>;
  /** Only what the plan reads: zone continents and names, and where quest givers stand. */
  world: PreBisWorld;
}
