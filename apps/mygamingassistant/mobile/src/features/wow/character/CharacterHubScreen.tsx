import WowFormScroll from "../shared/WowFormScroll";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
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
  return (
    <WowFormScroll testID={CHARACTER_TEST_IDS.hub}>
      {slug && name ? <SelectedCharacterCard character={character} name={name} slug={slug} /> : null}
      <CharacterLookupCard />
      <RecentCharacterList selected={slug} />
    </WowFormScroll>
  );
}
