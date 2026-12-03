import type { PlacedPick } from "@/games/wow-forever/types/builds/placedPick";

/** The shopping list while the item pages load. */
export type ItemPlacesState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; picks: readonly PlacedPick[] };
