import type { ItemCategoriesFile } from "@/games/wow-forever/types/auctionHouse/itemCategoriesFile";
import type { ClientItemFile } from "@/games/wow-forever/types/clientItemFile";
import type { GearFactsFile } from "@/games/wow-forever/types/gearFactsFile";
import type { GearSourcesFile } from "@/games/wow-forever/types/gearSourcesFile";

/** The data files each app loads its own way. Calling one again after it failed must try again. */
export interface WowDataFiles {
  items: () => Promise<ClientItemFile>;
  itemCategories: () => Promise<ItemCategoriesFile>;
  gearFacts: () => Promise<GearFactsFile>;
  gearSources: () => Promise<GearSourcesFile>;
  /** A continent's walk graph file, already inflated (see `worldMap/walkGraph.ts`). */
  walkGraph: (mapId: number) => Promise<ArrayBuffer>;
}
