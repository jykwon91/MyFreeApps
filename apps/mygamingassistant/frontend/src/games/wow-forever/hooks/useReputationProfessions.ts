import { useCallback, useState } from "react";
import {
  DEFAULT_REPUTATION_PROFESSIONS,
  REPUTATION_PROFESSIONS_STORAGE_KEY,
} from "@/games/wow-forever/data/reputation/reputationConfig";
import { parseStoredProfessions } from "@/games/wow-forever/lib/reputation/parseStoredProfessions";
import { readStored, writeStored } from "@/games/wow-forever/lib/platform/deviceStorage";
import type { CraftingProfession } from "@/games/wow-forever/types/crafting";

/** The professions picked on the reputation page, remembered between visits. */
export function useReputationProfessions(): [readonly CraftingProfession[], (next: CraftingProfession[]) => void] {
  const [professions, setProfessions] = useState<readonly CraftingProfession[]>(() =>
    readStored(REPUTATION_PROFESSIONS_STORAGE_KEY, parseStoredProfessions, DEFAULT_REPUTATION_PROFESSIONS),
  );
  const update = useCallback((next: CraftingProfession[]) => {
    writeStored(REPUTATION_PROFESSIONS_STORAGE_KEY, next);
    setProfessions(next);
  }, []);
  return [professions, update];
}
