import AdvisorLinkCard from "../advisor/AdvisorLinkCard";
import WowFormScroll from "../shared/WowFormScroll";
import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { isServerUnreachable } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { StaleDataBanner, useRefresh } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { CHARACTER_TEST_IDS, CHARACTER_WRONG_ANSWER } from "../../../constants/wowCharacter";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import { useSavedCharacterSheetFor } from "../../../lib/savedCharacterSheet";
import CharacterLookupCard from "./CharacterLookupCard";
import PlayerSettingsCard from "./PlayerSettingsCard";
import RecentCharacterList from "./RecentCharacterList";
import SelectedCharacterCard from "./SelectedCharacterCard";

/** The website's /wow-forever/character page: the selected character, a name to look up, and those looked up before. */
export default function CharacterHubScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { slug, name, character } = useSelectedCharacter();
  // The same request useSelectedCharacter makes, for whether it failed and to ask again.
  const query = useGetCharacterQuery(slug ?? skipToken);
  const { refreshControl } = useRefresh(() => (slug ? query.refetch() : undefined), query.error);
  const error = query.error ?? (query.currentData && !character ? CHARACTER_WRONG_ANSWER : undefined);
  // With no connection the card shows the level and class from the saved sheet, marked as saved.
  const savedSheet = useSavedCharacterSheetFor(slug);
  const saved = isServerUnreachable(query.error) ? savedSheet : null;
  const shownName = !character && saved ? characterFullName(saved.character) : name;
  return (
    // Always there, even with nothing to ask for: adding it later would redraw the hub and lose what was typed.
    <WowFormScroll refreshControl={refreshControl} testID={CHARACTER_TEST_IDS.hub}>
      <StaleDataBanner isShown={Boolean(character) && query.isError} />
      {slug && shownName ? <SelectedCharacterCard character={character} error={error} saved={saved} name={shownName} slug={slug} /> : null}
      <CharacterLookupCard />
      <AdvisorLinkCard />
      <RecentCharacterList selected={slug} />
      <PlayerSettingsCard />
    </WowFormScroll>
  );
}
