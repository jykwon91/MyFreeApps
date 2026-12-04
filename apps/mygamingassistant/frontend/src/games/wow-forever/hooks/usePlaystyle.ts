import { useCallback, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { BUILDS_PATH, BUILDS_STAT_PARAM, BUILDS_STYLE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/builds/playstyles";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";
import { playstyleFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";

/**
 * The picked playstyle (the path, else the last one used here) and the picked
 * stat (`?stat=`). Changing either keeps the rest of the URL.
 */
export function usePlaystyle(classId: WowClassId) {
  const { style } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const remembered = readStored<string | null>(BUILDS_STYLE_STORAGE_KEY, (raw) => (typeof raw === "string" ? raw : null), null);
  const playstyle = playstyleFor(classId, style ?? remembered);
  const stat = parseSearchStat(new URLSearchParams(search).get(BUILDS_STAT_PARAM));

  useEffect(() => {
    if (style === playstyle.id) writeStored(BUILDS_STYLE_STORAGE_KEY, playstyle.id);
  }, [style, playstyle.id]);

  const setPlaystyle = useCallback(
    (id: PlaystyleId) => {
      writeStored(BUILDS_STYLE_STORAGE_KEY, id);
      navigate({ pathname: `${BUILDS_PATH}/${id}`, search }, { replace: true });
    },
    [navigate, search],
  );

  const setStat = useCallback(
    (next: SearchStat) => {
      const params = new URLSearchParams(search);
      params.set(BUILDS_STAT_PARAM, next);
      navigate({ pathname: `${BUILDS_PATH}/${playstyle.id}`, search: `?${params.toString()}` }, { replace: true });
    },
    [navigate, search, playstyle.id],
  );

  return { playstyle, stat, setPlaystyle, setStat };
}
