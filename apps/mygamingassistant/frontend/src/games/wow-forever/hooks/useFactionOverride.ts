import { useCallback } from "react";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";
import { useWowSearchParams } from "@/games/wow-forever/hooks/useWowSearchParams";
import { FACTION_PARAM, parseFactionParam } from "@/games/wow-forever/lib/factionParam";

export interface FactionOverride {
  faction: PlayerFaction | null;
  /** Drop the override (you picked a faction yourself). */
  clear: () => void;
}

export function useFactionOverride(): FactionOverride {
  const [params, setParams] = useWowSearchParams();
  const clear = useCallback(
    () =>
      setParams(
        (prev) => {
          prev.delete(FACTION_PARAM);
          return prev;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { faction: parseFactionParam(params.get(FACTION_PARAM)), clear };
}
