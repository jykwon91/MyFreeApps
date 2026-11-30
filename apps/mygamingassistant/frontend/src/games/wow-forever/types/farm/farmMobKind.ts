/** Why a mob is, or isn't, ranked as a farm target (`scripts/wow_farm/farm_drops.py`). */
export const FARM_MOB_KIND = {
  farm: "",
  elite: "elite",
  rare: "rare",
  boss: "boss",
  few: "few",
  slow: "slow",
  town: "town",
  reputation: "reputation",
  scripted: "scripted",
} as const;
export type FarmMobKind = (typeof FARM_MOB_KIND)[keyof typeof FARM_MOB_KIND];
