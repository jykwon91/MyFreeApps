import type { FarmCraft } from "@/games/wow-forever/types/farm/farmCraft";
import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";
import type { ItemSources } from "@/games/wow-forever/types/recipeSources";

/** One section of the farm page: a material of the recipe, or of a material you make. */
export interface FarmMaterial {
  id: number;
  name: string;
  /** How many one craft of the recipe needs, in all. */
  need: number;
  /** The recipe itself asks for it. */
  direct: boolean;
  /** The materials it's an ingredient of ("Needed for Bolt of Runecloth"). */
  neededFor: string[];
  /** Vendors, gathering, skinning and the rest; `drop` is always null (creature drops are in `drop` below). */
  sources: ItemSources;
  drop: FarmDrop | null;
  craft: FarmCraft | null;
  /** Its ingredients have sections of their own. */
  expanded: boolean;
  /** It's made from something that is made from it, so that ingredient isn't expanded. */
  loop: boolean;
}
