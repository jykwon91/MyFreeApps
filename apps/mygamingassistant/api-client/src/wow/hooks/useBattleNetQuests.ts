import { useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetCompletedQuestsQuery } from "../api/wowCharacterApi";
import { usePlayerSettings } from "./usePlayerSettings";
import { characterNameFromSlug } from "../lib/character/characterSlug";
import { isNotFoundError } from "../lib/isNotFoundError";
import type { BattleNetQuestsState } from "../types/dungeons/battleNetQuestsState";

/** The quests the character "Use for MGA's pages" saved has completed, from Battle.net. Cached data stays while it refetches. */
export function useBattleNetQuests(): BattleNetQuestsState {
  const [{ characterSlug }] = usePlayerSettings();
  const { data, error, isFetching, refetch } = useGetCompletedQuestsQuery(characterSlug ?? skipToken);
  return useMemo((): BattleNetQuestsState => {
    if (!characterSlug) return { kind: "none" };
    const characterName = characterNameFromSlug(characterSlug);
    if (data) return { kind: "ready", characterName, ids: new Set(data.quest_ids) };
    if (error) {
      if (isNotFoundError(error)) return { kind: "not-found", characterName };
      return { kind: "error", retry: () => void refetch(), retrying: isFetching };
    }
    return { kind: "loading" };
  }, [characterSlug, data, error, isFetching, refetch]);
}

export interface BattleNetQuestsRefresh {
  /** Whether a character is selected: only then is there anything to ask Battle.net again. */
  canRefresh: boolean;
  /** Asks again; settles when Blizzard has answered or failed, with whether it answered ("can't find the character" is an answer). */
  refresh: () => Promise<boolean>;
}

/** Asks Battle.net for the selected character's completed quests again (a pull-down). RTK shares the cache entry with `useBattleNetQuests`. */
export function useBattleNetQuestsRefresh(): BattleNetQuestsRefresh {
  const [{ characterSlug }] = usePlayerSettings();
  const { refetch } = useGetCompletedQuestsQuery(characterSlug ?? skipToken);
  return {
    canRefresh: characterSlug !== null,
    refresh: async () => {
      if (!characterSlug) return true;
      const { isError, error } = await refetch();
      return !isError || isNotFoundError(error);
    },
  };
}
