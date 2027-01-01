import { useMemo } from "react";
import { boardPrefs, useBoardPref } from "../lib/boardPrefs";
import type { BoardLoadout } from "../types/BoardLoadout";
import { loadoutKey, parseLoadout, toggledLoadout } from "../utils/loadout";

/** The utilities carried on one side of a game, kept on the phone under the website's own name for it. */
export function useLoadout(gameSlug: string, side: string): BoardLoadout {
  const key = loadoutKey(gameSlug, side);
  const raw = useBoardPref(key);
  const loadout = useMemo(() => parseLoadout(raw), [raw]);
  return {
    loadout,
    toggle: (slug) => boardPrefs.write(key, JSON.stringify(toggledLoadout(parseLoadout(boardPrefs.read(key)), slug))),
    clear: (landingSide) => {
      boardPrefs.remove(key);
      if (landingSide) boardPrefs.remove(loadoutKey(gameSlug, landingSide));
    },
  };
}
