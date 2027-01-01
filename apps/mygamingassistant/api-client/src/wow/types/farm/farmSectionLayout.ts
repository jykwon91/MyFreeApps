import type { FarmMethod } from "./farmMethod";

/** What one material's section shows, and in what order. */
export interface FarmSectionLayout {
  method: FarmMethod;
  /** There are ranked mobs to list. */
  hasRanked: boolean;
  /** Vendors, disenchanting, skinning, a quest, fishing or gathering to list. */
  hasOtherSources: boolean;
  /** The mobs come before the other ways: they are the main one. */
  mobsFirst: boolean;
  /** The mobs are only the second choice (bought or crafted), so they fold away. */
  mobsAside: boolean;
  /** The "not in the ranking" list starts open: there is no ranked mob and nothing easier. */
  othersOpen: boolean;
}
