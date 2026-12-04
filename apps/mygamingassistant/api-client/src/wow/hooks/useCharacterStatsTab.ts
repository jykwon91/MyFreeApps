import { useCallback, useState } from "react";
import { CHARACTER_STATS_TAB_STORAGE_KEY } from "../data/character/characterStatsConfig";
import { defaultStatsTab, parseStatsTab } from "../lib/character/characterStats";
import { readStored, writeStored } from "../lib/platform/deviceStorage";
import type { CharacterStatsTab } from "../types/character/characterStatsTab";

/** The stats tab this browser picked; until it picks one, the tab the class looks at first. */
export function useCharacterStatsTab(className: string): [CharacterStatsTab, (tab: CharacterStatsTab) => void] {
  const [picked, setPicked] = useState<CharacterStatsTab | null>(() =>
    readStored<CharacterStatsTab | null>(CHARACTER_STATS_TAB_STORAGE_KEY, parseStatsTab, null),
  );
  const pick = useCallback((tab: CharacterStatsTab) => {
    setPicked(tab);
    writeStored(CHARACTER_STATS_TAB_STORAGE_KEY, tab);
  }, []);
  return [picked ?? defaultStatsTab(className), pick];
}
