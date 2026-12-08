import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useEffect } from "react";
import { dropSavedCompletedQuests, restoreDroppedCompletedQuests, useSavedCompletedQuests } from "../../../lib/savedCompletedQuests";

/**
 * Keeps the saved completed quests to the selected character: dropped when no character, or another one, is selected ("Stop using"
 * and switching end up here), and brought back by undoing the stop. It never asks Blizzard for anything: the dungeon pages save what
 * they load. Draws nothing.
 */
export default function SavedCompletedQuestsKeeper() {
  const [{ characterSlug }] = usePlayerSettings();
  const savedSlug = useSavedCompletedQuests()?.slug;

  useEffect(() => {
    if (savedSlug && savedSlug !== characterSlug) dropSavedCompletedQuests();
  }, [savedSlug, characterSlug]);

  useEffect(() => {
    if (characterSlug) restoreDroppedCompletedQuests(characterSlug);
  }, [characterSlug]);

  return null;
}
