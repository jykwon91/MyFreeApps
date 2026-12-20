import type { CraftingRank } from "../data/professions/crafting/craftingTrainers";
import type { ResolvedRouteEntry } from "./crafting";
import type { RowState } from "./craftRowState";

/** One thing the leveling route lists, in order: a rank-up banner, the specialization fork, or a recipe row. */
export type RouteItem =
  | { kind: "rank"; rank: CraftingRank }
  | { kind: "fork" }
  | { kind: "entry"; entry: ResolvedRouteEntry; state: RowState; makesTool: boolean };
