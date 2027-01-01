import { useCallback, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useLiveLocation } from "@platform/ui";
import { BUILDS_PATH, BUILDS_STAT_PARAM } from "@mygamingassistant/api-client/wow/data/builds/playstyles";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";
import { playstyleFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import { readRememberedPlaystyle, rememberPlaystyle } from "@mygamingassistant/api-client/wow/lib/builds/rememberedPlaystyle";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import { isSameGearPage } from "@/games/wow-forever/lib/isSameGearPage";

/**
 * The picked playstyle (the path, else the last one used here) and the picked
 * stat (`?stat=`). Changing either keeps the rest of the newest URL, which may not have rendered yet.
 */
export function usePlaystyle(classId: WowClassId) {
  const { style } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const readLocation = useLiveLocation(isSameGearPage);
  const remembered = readRememberedPlaystyle();
  const playstyle = playstyleFor(classId, style ?? remembered);
  const stat = parseSearchStat(new URLSearchParams(search).get(BUILDS_STAT_PARAM));

  useEffect(() => {
    if (style === playstyle.id) rememberPlaystyle(playstyle.id);
  }, [style, playstyle.id]);

  const setPlaystyle = useCallback(
    (id: PlaystyleId) => {
      rememberPlaystyle(id);
      navigate({ pathname: `${BUILDS_PATH}/${id}`, search: readLocation().search }, { replace: true });
    },
    [navigate, readLocation],
  );

  const setStat = useCallback(
    (next: SearchStat) => {
      const live = readLocation();
      const params = new URLSearchParams(live.search);
      params.set(BUILDS_STAT_PARAM, next);
      // A playstyle just picked is in the newest path; plain /builds gets the one shown.
      const picked = live.pathname.slice(`${BUILDS_PATH}/`.length);
      const id = picked ? playstyleFor(classId, picked).id : playstyle.id;
      navigate({ pathname: `${BUILDS_PATH}/${id}`, search: `?${params.toString()}` }, { replace: true });
    },
    [navigate, readLocation, classId, playstyle.id],
  );

  return { playstyle, stat, setPlaystyle, setStat };
}
