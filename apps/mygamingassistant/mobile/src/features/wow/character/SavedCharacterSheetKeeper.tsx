import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { statusOf } from "@mygamingassistant/api-client/wow/lib/queryErrorStatus";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useEffect, useRef } from "react";
import { discardSavedCharacterSheet, dropSavedCharacterSheet, restoreDroppedCharacterSheet, saveCharacterSheet, useSavedCharacterSheet } from "../../../lib/savedCharacterSheet";

/**
 * Keeps the selected character's sheet on the phone, and nothing else. It is saved when a load brings something new
 * (an answer identical to the last one saves nothing; one that is no newer than what is saved, nothing either), and dropped when no character, or another one, is selected
 * (stopping or switching end up here; forgetting only applies to names no one uses, which have nothing saved), and for
 * good when Blizzard no longer has the character. Undoing a stop brings the dropped sheet back. Draws nothing.
 */
export default function SavedCharacterSheetKeeper() {
  const [{ characterSlug }] = usePlayerSettings();
  const { data, error, isError, fulfilledTimeStamp } = useGetCharacterQuery(characterSlug ?? skipToken);
  const saved = useSavedCharacterSheet();
  const savedSlug = saved?.slug;
  const gone = statusOf(error) === 404;
  // Read by the effects below without making them run on every poll: RTK keeps the last good answer through errors,
  // and for a while after the screens using it are gone, so an effect must not take it for a new one.
  const latest = useRef({ fulfilledAt: 0, savedAt: 0 });
  // The answer Blizzard last said no after: it is never saved again.
  const goneAfter = useRef(0);

  // First, so the effects below read this render's values.
  useEffect(() => {
    latest.current = { fulfilledAt: fulfilledTimeStamp ?? 0, savedAt: savedSlug === characterSlug ? (saved?.savedAt ?? 0) : 0 };
  });

  useEffect(() => {
    if (savedSlug && savedSlug !== characterSlug) dropSavedCharacterSheet();
  }, [savedSlug, characterSlug]);

  useEffect(() => {
    if (!gone) return;
    goneAfter.current = latest.current.fulfilledAt;
    discardSavedCharacterSheet();
  }, [gone]);

  // Undoing "Stop using" selects the character again: its dropped sheet comes back, until a newer load replaces it.
  useEffect(() => {
    if (characterSlug) restoreDroppedCharacterSheet(characterSlug);
  }, [characterSlug]);

  // Saved only when a newer answer than the saved one has arrived (identical polls don't rerun this), stamped with when it
  // arrived; never while the last request failed (the cached answer is then older than the failure), and never an
  // answer that Blizzard has since said no to.
  useEffect(() => {
    const { fulfilledAt, savedAt } = latest.current;
    if (!data || data.slug !== characterSlug || isError || gone) return;
    if (fulfilledAt <= goneAfter.current || fulfilledAt <= savedAt) return;
    saveCharacterSheet(data, fulfilledAt);
  }, [data, characterSlug, isError, gone]);

  return null;
}
