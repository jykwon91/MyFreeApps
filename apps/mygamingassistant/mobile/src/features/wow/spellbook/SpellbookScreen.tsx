import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { Stack, useLocalSearchParams } from "expo-router";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import UnknownClass from "../classes/UnknownClass";
import WowScreenScroll from "../shared/WowScreenScroll";
import ClassSpellbook from "./ClassSpellbook";

/** The website's /wow-forever/spellbook/:class page. */
export default function SpellbookScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { class: classParam } = useLocalSearchParams<{ class: string }>();
  const wowClass = findClass(classParam);
  return (
    <>
      <Stack.Screen options={{ title: wowClass ? CLASSES_COPY.spellbook(wowClass.name) : SPELLBOOK_COPY.title }} />
      {wowClass ? (
        <ClassSpellbook classId={wowClass.id} key={wowClass.id} />
      ) : (
        <WowScreenScroll testID={SPELLBOOK_TEST_IDS.screen}>
          <UnknownClass basePath={SPELLBOOK_PATH} name={classParam} />
        </WowScreenScroll>
      )}
    </>
  );
}
