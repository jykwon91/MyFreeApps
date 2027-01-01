import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { parseSearchStat } from "@mygamingassistant/api-client/wow/lib/builds/parseSearchStat";
import { playstyleFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import { readRememberedPlaystyle, rememberPlaystyle } from "@mygamingassistant/api-client/wow/lib/builds/rememberedPlaystyle";
import type { SearchStat } from "@mygamingassistant/api-client/wow/lib/builds/statSearchWeights";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import { useEffect, useState } from "react";

/**
 * The picked playstyle (the one in the route, else the last one used) and the picked stat for "By stat" (the route's `stat`, else the default). The choice is remembered for
 * the next visit; the route is not rewritten, as a phone has no address to share.
 */
export function useBuildsPlaystyle(classId: WowClassId, routeStyle: string | undefined, routeStat: string | undefined) {
  const [picked, setPicked] = useState<string | null>(() => routeStyle ?? readRememberedPlaystyle());
  const [stat, setStat] = useState<SearchStat>(() => parseSearchStat(routeStat ?? null));
  const playstyle = playstyleFor(classId, picked);

  useEffect(() => {
    if (routeStyle === playstyle.id) rememberPlaystyle(playstyle.id);
  }, [routeStyle, playstyle.id]);

  function setPlaystyle(id: PlaystyleId) {
    rememberPlaystyle(id);
    setPicked(id);
  }

  return { playstyle, stat, setPlaystyle, setStat };
}
