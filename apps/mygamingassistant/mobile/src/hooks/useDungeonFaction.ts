import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { FACTION_PARAM } from "@mygamingassistant/api-client/wow/lib/factionParam";
import { dungeonQuestFaction } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonQuestFaction";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useCallback } from "react";

/**
 * The faction the dungeon page shows quests for, and the way to change it. A change is for this visit only: it is written to the
 * route (replacing its entry, and left out when it is the saved faction) and never to the saved settings, which other pages read.
 */
export function useDungeonFaction(): [PlayerFaction, (faction: PlayerFaction) => void] {
  const [params, setParams] = useWowSearchParams();
  const [{ faction: saved }] = usePlayerSettings();
  const faction = dungeonQuestFaction(params, saved);
  const change = useCallback(
    (next: PlayerFaction) =>
      setParams(
        (current) => {
          const query = new URLSearchParams(current);
          if (next === saved) query.delete(FACTION_PARAM);
          else query.set(FACTION_PARAM, next);
          return query;
        },
        { replace: true },
      ),
    [saved, setParams],
  );
  return [faction, change];
}
