import { buildSortChoices } from "../../../lib/professionTiers/buildSortChoices";
import type { CrateSort } from "../../../types/crates/crateSort";
import type { CrateSortKey } from "../../../types/crates/crateSortKey";

export const DEFAULT_CRATE_SORT: CrateSort = { key: "perReward", direction: "asc" };

export const CRATE_SORT_KEYS: readonly CrateSortKey[] = ["name", "tier", "cratePrice", "bundleCost", "total", "reward", "perReward"];

export const CRATE_SORT_LABEL: Readonly<Record<CrateSortKey, string>> = {
  name: "Crate",
  tier: "Tier",
  cratePrice: "Crate price",
  bundleCost: "Bundle cost",
  total: "Total",
  reward: "Rewards",
  perReward: "Per reward",
};

export const CRATE_SORT_CHOICES = buildSortChoices(CRATE_SORT_KEYS, CRATE_SORT_LABEL);
