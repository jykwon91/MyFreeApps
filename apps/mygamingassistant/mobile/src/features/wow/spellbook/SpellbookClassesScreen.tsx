import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import ClassList from "../shared/ClassList";
import WowScreenScroll from "../shared/WowScreenScroll";

/** The website's /wow-forever/spellbook page: pick a class to see its spells. */
export default function SpellbookClassesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowScreenScroll testID={SPELLBOOK_TEST_IDS.classes}>
      <ClassList basePath={SPELLBOOK_PATH} />
    </WowScreenScroll>
  );
}
