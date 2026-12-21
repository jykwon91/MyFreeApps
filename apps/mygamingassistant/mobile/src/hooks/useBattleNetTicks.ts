import { type BattleNetQuestsRefresh, useBattleNetQuests, useBattleNetQuestsRefresh } from "@mygamingassistant/api-client/wow/hooks/useBattleNetQuests";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { characterNameFromSlug } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { NO_QUESTS } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import type { BattleNetQuestsState } from "@mygamingassistant/api-client/wow/types/dungeons/battleNetQuestsState";
import { useEffect, useMemo } from "react";
import { discardSavedCompletedQuests, saveCompletedQuests, useSavedCompletedQuests } from "../lib/savedCompletedQuests";

export interface BattleNetTicks {
  state: BattleNetQuestsState;
  /** "Test Character"; null with no character selected. */
  characterName: string | null;
  /** The quests ticked from Battle.net: its answer, or while there is none, what the phone saved from the last one. */
  ids: ReadonlySet<number>;
  /** When `ids` are the saved ones, when they arrived; null for Battle.net's own answer or none. */
  savedAt: number | null;
  refresh: BattleNetQuestsRefresh;
}

function sameIds(saved: readonly number[], ids: ReadonlySet<number>): boolean {
  return saved.length === ids.size && saved.every((id) => ids.has(id));
}

/**
 * What Battle.net says the selected character has completed, kept on the phone for the next time (replaced only when the answer
 * differs, and dropped for good when Blizzard no longer has the character). Until Battle.net answers, or when it can't, the saved list
 * stands in, so a start with no connection doesn't show done quest lines as "Not started".
 */
export function useBattleNetTicks(): BattleNetTicks {
  const state = useBattleNetQuests();
  const refresh = useBattleNetQuestsRefresh();
  const [{ characterSlug }] = usePlayerSettings();
  const saved = useSavedCompletedQuests();
  const savedFor = saved && saved.slug === characterSlug ? saved : null;
  const readyIds = state.kind === "ready" ? state.ids : null;
  const isGone = state.kind === "not-found";

  useEffect(() => {
    if (characterSlug && readyIds && !(savedFor && sameIds(savedFor.ids, readyIds))) saveCompletedQuests(characterSlug, [...readyIds], Date.now());
  }, [characterSlug, readyIds, savedFor]);

  useEffect(() => {
    if (isGone) discardSavedCompletedQuests();
  }, [isGone]);

  const characterName = characterSlug ? characterNameFromSlug(characterSlug) : null;
  const savedIds = useMemo(() => (savedFor ? new Set(savedFor.ids) : NO_QUESTS), [savedFor]);
  if (readyIds) return { state, characterName, ids: readyIds, savedAt: null, refresh };
  if (savedFor && (state.kind === "loading" || state.kind === "error")) return { state, characterName, ids: savedIds, savedAt: savedFor.savedAt, refresh };
  return { state, characterName, ids: NO_QUESTS, savedAt: null, refresh };
}
