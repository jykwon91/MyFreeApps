import type { ItemCategoriesFile } from "../auctionHouse/itemCategoriesFile";
import type { ClientItemFile } from "../clientItemFile";
import type { GearFactsFile } from "../gearFactsFile";
import type { GearSourcesFile } from "../gearSourcesFile";

/** The data files each app loads its own way. Calling one again after it failed must try again. */
export interface WowDataFiles {
  items: () => Promise<ClientItemFile>;
  itemCategories: () => Promise<ItemCategoriesFile>;
  gearFacts: () => Promise<GearFactsFile>;
  gearSources: () => Promise<GearSourcesFile>;
  /** A continent's walk graph file, already inflated (see `worldMap/walkGraph.ts`); null where the app doesn't carry them (walks are straight lines). */
  walkGraph: ((mapId: number) => Promise<ArrayBuffer>) | null;
}
