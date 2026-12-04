import type { RouteStep } from "../../data/professions/professionTypes";
import type { ResolvedRouteEntry } from "../crafting";

/** A profession's whole route as its guide has it: a crafting route joined to the recipe data, or a hand-written one. */
export type AskProfessionRoute =
  | { kind: "crafting"; entries: readonly ResolvedRouteEntry[]; priced: boolean }
  | { kind: "guide"; steps: readonly RouteStep[] };
