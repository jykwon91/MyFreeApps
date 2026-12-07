import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useEffect } from "react";
import { dropSavedCharacterSheet, restoreDroppedCharacterSheet, saveCharacterSheet, useSavedCharacterSheet } from "../../../lib/savedCharacterSheet";

/**
 * Keeps the selected character's last loaded sheet on the phone, and nothing else: it is saved after each load that
 * brings something new, and dropped the moment no character, or another one, is selected (stopping or switching end up here; forgetting
 * only applies to names no one uses, which have nothing saved). Undoing a stop brings the dropped sheet back. Draws nothing.
 */
export default function SavedCharacterSheetKeeper() {
  const [{ characterSlug }] = usePlayerSettings();
  const { data, fulfilledTimeStamp } = useGetCharacterQuery(characterSlug ?? skipToken);
  const saved = useSavedCharacterSheet();
  const savedSlug = saved?.slug;

  useEffect(() => {
    if (savedSlug && savedSlug !== characterSlug) dropSavedCharacterSheet();
  }, [savedSlug, characterSlug]);

  // Undoing "Stop using" selects the character again: its dropped sheet comes back, until a newer load replaces it.
  useEffect(() => {
    if (characterSlug) restoreDroppedCharacterSheet(characterSlug);
  }, [characterSlug]);

  useEffect(() => {
    if (data && data.slug === characterSlug && fulfilledTimeStamp) saveCharacterSheet(data, fulfilledTimeStamp);
  }, [data, characterSlug, fulfilledTimeStamp]);

  return null;
}
