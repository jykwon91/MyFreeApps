import type { StatKey } from "../../data/statKeys";

/**
 * How much better a crafted item or an enchant makes the slot, in points of the wearer's best main stat:
 * "+4 Intellect". Whole for gear; an enchant's has one decimal and may be under one.
 */
export interface UpgradeGain {
  points: number;
  stat: StatKey;
}
