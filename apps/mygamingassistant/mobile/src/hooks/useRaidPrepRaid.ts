import { RAID_PARAM, raidFromParam } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidFromParam";
import { readLastRaid, writeLastRaid } from "@mygamingassistant/api-client/wow/lib/raidPrep/lastRaid";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useCallback, useState } from "react";
import { PHONE_RAIDS, RAID_PREP_MESSAGES } from "../constants/wowRaidPrep";

interface RaidChoice {
  raid: RaidPrepRaid;
  pick: (key: RaidPrepKey) => void;
  /** Why the raid shown isn't the one a link named; null when it is, or nothing was named. */
  note: string | null;
}

/**
 * The raid on the screen: the one `?raid=` names, else the one picked last time, else the default raid. A link naming a raid the phone doesn't have
 * (or none of the open raids) shows the first with a note saying so. Picking one is written to the link and remembered.
 */
export function useRaidPrepRaid(): RaidChoice {
  const [params, setParams] = useWowSearchParams();
  const [remembered] = useState(readLastRaid);
  // An empty `?raid=` names nothing: the remembered raid, no note. A raid the phone lacks (Onyxia) is not swapped for the remembered one: the link asked for something else, so it says so.
  const named = params.get(RAID_PARAM) || null;
  const raid = raidFromParam(named ?? remembered, PHONE_RAIDS);
  const pick = useCallback(
    (key: RaidPrepKey) => {
      writeLastRaid(key);
      setParams((current) => {
        const next = new URLSearchParams(current);
        next.set(RAID_PARAM, key);
        return next;
      }, { replace: true });
    },
    [setParams],
  );
  if (named === null || named === raid.key) return { raid, pick, note: null };
  const known = RAID_PREP_RAIDS.find((r) => r.key === named);
  return { raid, pick, note: known ? RAID_PREP_MESSAGES.notInApp(known.name, raid.name) : RAID_PREP_MESSAGES.unknownRaid(raid.name) };
}
