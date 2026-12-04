import type { AuctionFilters } from "./auctionFilters";
import type { CraftingProfession } from "../crafting";
import type { PriceFaction } from "../priceFaction";

/** What the Auction house page hands its profession view. */
export interface ProfessionAuctionProps {
  profession: CraftingProfession;
  professionLabel: string;
  house: PriceFaction;
  recipe: number | null;
  onRecipe: (next: number | null) => void;
  filters: AuctionFilters;
  onFilters: (patch: Partial<AuctionFilters>) => void;
  onClearFilters: () => void;
}
