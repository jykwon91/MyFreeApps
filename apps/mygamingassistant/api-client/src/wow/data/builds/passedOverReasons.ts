import type { UngettableKind } from "../../types/builds/ungettableKind";

/** Why a higher-ranked item isn't on the shopping list. */
export const PASSED_OVER_REASONS: Readonly<Record<UngettableKind, string>> = {
  unknown: "where to get it isn't known",
  raid: "it's a raid drop, and this list leaves raid loot out",
  closed: "only the other faction or another class can get it",
};
