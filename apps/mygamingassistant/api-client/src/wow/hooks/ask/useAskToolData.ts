import { useMemo } from "react";
import { useDispatch } from "react-redux";
import { loadWowIconFile } from "../../data/icons/loadWowIconFile";
import { loadGoldFarms } from "../../gold/loadGoldFarms";
import { loadProfessionRoute } from "../../lib/ask/loadProfessionRoute";
import { loadClientItems } from "../../lib/clientItemsLoader";
import { loadDungeons } from "../../lib/dungeons/loadDungeons";
import { loadRares } from "../../lib/rares/loadRares";
import { usePlayerSettings } from "../usePlayerSettings";
import { fetchAskPrices, fetchAskServerStatus } from "../../lib/ask/askLiveData";
import { loadAskWalkGraphs } from "../../lib/ask/loadAskWalkGraphs";
import { useWorldMap } from "../useWorldMap";
import { useWowRegion } from "../useWowRegion";
import type { WowDispatch } from "../../types/platform/wowDispatch";
import type { AskToolData } from "../../types/ask/askToolData";
import type { AskToolDataState } from "../../types/ask/askToolDataState";
import { buildPlaces } from "../../worldMap/places";

/**
 * The World Map loads with the page (every NPC and place answer needs it) —
 * the same merged data the map page uses, with the "Seen in game" captures over Classic;
 * everything else loads the first time Claude asks for it.
 */
export function useAskToolData(): AskToolDataState {
  const { status, data: world, retry } = useWorldMap();
  const [player, updatePlayer] = usePlayerSettings();
  const [region] = useWowRegion();
  const dispatch = useDispatch<WowDispatch>();
  const places = useMemo(() => (world ? buildPlaces(world) : []), [world]);
  const data = useMemo<AskToolData | null>(
    () =>
      world
        ? {
            world,
            places,
            loadItems: loadClientItems,
            loadDungeons,
            loadWalkGraphs: loadAskWalkGraphs,
            loadRares,
            loadGoldFarms,
            loadIcons: loadWowIconFile,
            loadProfessionRoute,
            loadPrices: (house) => fetchAskPrices(dispatch, house),
            loadServerStatus: (askedRegion) => fetchAskServerStatus(dispatch, askedRegion),
            player,
            region,
          }
        : null,
    [world, places, player, region, dispatch],
  );
  return { status, data, retry, player, updatePlayer };
}
