import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { characterNameFromSlug, characterSlugFromName } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { StaleDataBanner, useRefresh } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { CHARACTER_TEST_IDS, CHARACTER_WRONG_ANSWER, SAVED_SHEET_MESSAGES } from "../../../constants/wowCharacter";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import { useOfflineCharacterSheet } from "../../../lib/savedCharacterSheet";
import { formatSavedTime } from "../../../utils/formatSavedTime";
import WowScreenScroll from "../shared/WowScreenScroll";
import CharacterSheet from "./CharacterSheet";
import CharacterSheetError from "./CharacterSheetError";
import CharacterSheetSkeleton from "./CharacterSheetSkeleton";

/** The website's /wow-forever/character/:slug page: one character's picture, gear and stats, from Blizzard. */
export default function CharacterSheetScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = characterSlugFromName(raw ?? "");
  const query = useGetCharacterQuery(slug ?? skipToken);
  const character = query.currentData?.slug === slug ? query.currentData : undefined;
  // A name that isn't one was never asked for, so there is nothing to ask again.
  const { refreshControl } = useRefresh(() => query.refetch(), query.error);
  // The selected character's saved sheet stands in only while the server can't be reached.
  const [{ characterSlug }] = usePlayerSettings();
  const saved = useOfflineCharacterSheet(slug === characterSlug ? slug : null, query.error);
  const [, remember] = useRecentCharacters();
  const found = character?.slug;
  // Remembered only once Blizzard knows the name.
  useEffect(() => {
    if (found) remember(found);
  }, [found, remember]);

  let title: string = CHARACTER_COPY.title;
  const shown = character ?? saved?.character;
  if (shown) title = characterFullName(shown);
  else if (slug) title = characterNameFromSlug(slug);

  function renderBody() {
    if (slug === null) return <CharacterSheetError error={{ status: 400 }} />;
    if (character) {
      return (
        <>
          <StaleDataBanner isShown={query.isError} />
          <CharacterSheet key={character.slug} answeredAt={query.fulfilledTimeStamp ?? 0} character={character} />
        </>
      );
    }
    if (saved) {
      return (
        <>
          <StaleDataBanner isShown message={SAVED_SHEET_MESSAGES.banner(formatSavedTime(saved.savedAt))} />
          <CharacterSheet key={saved.slug} answeredAt={saved.savedAt} character={saved.character} />
        </>
      );
    }
    // An answer for some other name is a failed lookup too: waiting on it would never end.
    if (query.isError || query.currentData) return <CharacterSheetError error={query.error ?? CHARACTER_WRONG_ANSWER} onRetry={query.refetch} slug={slug} />;
    return <CharacterSheetSkeleton />;
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <WowScreenScroll refreshControl={slug ? refreshControl : undefined} testID={CHARACTER_TEST_IDS.sheet}>
        {renderBody()}
      </WowScreenScroll>
    </>
  );
}
