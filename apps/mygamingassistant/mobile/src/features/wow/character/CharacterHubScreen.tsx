import WowFormScroll from "../shared/WowFormScroll";
import { useGetCharacterQuery } from "@mygamingassistant/api-client/wow/api/wowCharacterApi";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { useRefresh } from "@platform/mobile";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import CharacterLookupCard from "./CharacterLookupCard";
import RecentCharacterList from "./RecentCharacterList";
import SelectedCharacterCard from "./SelectedCharacterCard";

/** The website's /wow-forever/character page: the selected character, a name to look up, and those looked up before. */
export default function CharacterHubScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { slug, name, character } = useSelectedCharacter();
  // The same request useSelectedCharacter makes, for whether it failed and to ask again.
  const query = useGetCharacterQuery(slug ?? skipToken);
  const { refreshControl } = useRefresh(() => query.refetch(), query.error);
  return (
    <WowFormScroll refreshControl={slug ? refreshControl : undefined} testID={CHARACTER_TEST_IDS.hub}>
      {slug && name ? <SelectedCharacterCard character={character} error={query.error} name={name} slug={slug} /> : null}
      <CharacterLookupCard />
      <RecentCharacterList selected={slug} />
    </WowFormScroll>
  );
}
