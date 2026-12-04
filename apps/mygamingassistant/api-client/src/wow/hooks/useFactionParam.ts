import { useCallback } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import { LEADERBOARD_PARAMS } from "../data/guild/leaderboardConfig";
import { positiveWholeNumber } from "../lib/guild/positiveWholeNumber";
import type { FactionParam } from "../types/guild/factionParam";

/** The faction standing board's faction, kept in `?faction=`; changing it replaces the history entry and keeps the other params. */
export function useFactionParam(): FactionParam {
  const [params, setParams] = useWowSearchParams();
  const faction = positiveWholeNumber(params.get(LEADERBOARD_PARAMS.faction));
  const setFaction = useCallback(
    (id: number | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (id === null) next.delete(LEADERBOARD_PARAMS.faction);
          else next.set(LEADERBOARD_PARAMS.faction, String(id));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { faction, setFaction };
}
