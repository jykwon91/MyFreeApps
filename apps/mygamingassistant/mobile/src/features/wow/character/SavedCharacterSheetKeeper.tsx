import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { statusOf } from "@mygamingassistant/api-client/wow/lib/queryErrorStatus";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useEffect } from "react";
import { discardSavedCharacterSheet, dropSavedCharacterSheet, restoreDroppedCharacterSheet, saveCharacterSheet, useSavedCharacterSheet } from "../../../lib/savedCharacterSheet";

/**
 * Keeps the selected character's sheet on the phone, and nothing else. It is saved when a load brings something new
 * (an answer identical to the last one saves nothing), and dropped when no character, or another one, is selected
 * (stopping or switching end up here; forgetting only applies to names no one uses, which have nothing saved), and for
 * good when Blizzard no longer has the character. Undoing a stop brings the dropped sheet back. Draws nothing.
 */
export default function SavedCharacterSheetKeeper() {
  const [{ characterSlug }] = usePlayerSettings();
  const { data, error } = useGetCharacterQuery(characterSlug ?? skipToken);
  const saved = useSavedCharacterSheet();
  const savedSlug = saved?.slug;
  const gone = statusOf(error) === 404;

  useEffect(() => {
    if (savedSlug && savedSlug !== characterSlug) dropSavedCharacterSheet();
  }, [savedSlug, characterSlug]);

  useEffect(() => {
    if (gone) discardSavedCharacterSheet();
  }, [gone]);

  // Undoing "Stop using" selects the character again: its dropped sheet comes back, until a newer load replaces it.
  useEffect(() => {
    if (characterSlug) restoreDroppedCharacterSheet(characterSlug);
  }, [characterSlug]);

  // Only a new answer saves, not each poll that finds the same one (every save rewrites the file). Its time is when it arrived.
  useEffect(() => {
    if (data && data.slug === characterSlug && !gone) saveCharacterSheet(data, Date.now());
  }, [data, characterSlug, gone]);

  return null;
}
