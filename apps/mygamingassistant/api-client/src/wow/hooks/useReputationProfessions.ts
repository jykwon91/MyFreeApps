import { useCallback, useState } from "react";
import {
  DEFAULT_REPUTATION_PROFESSIONS,
  REPUTATION_PROFESSIONS_STORAGE_KEY,
} from "../data/reputation/reputationConfig";
import { parseStoredProfessions } from "../lib/reputation/parseStoredProfessions";
import { readStored, writeStored } from "../lib/platform/deviceStorage";
import type { CraftingProfession } from "../types/crafting";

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
