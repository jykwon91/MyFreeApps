import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { Stack, useLocalSearchParams } from "expo-router";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { TALENTS_TEST_IDS, TALENTS_TITLE } from "../../../constants/wowTalents";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import UnknownClass from "../classes/UnknownClass";
import WowScreenScroll from "../shared/WowScreenScroll";
import ClassTalents from "./ClassTalents";

/** The website's /wow-forever/talents/:class page. */
export default function TalentsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { class: classParam } = useLocalSearchParams<{ class: string }>();
  const wowClass = findClass(classParam);
  return (
    <>
      <Stack.Screen options={{ title: wowClass ? CLASSES_COPY.talents(wowClass.name) : TALENTS_TITLE }} />
      {wowClass ? (
        <ClassTalents classId={wowClass.id} key={wowClass.id} />
      ) : (
        <WowScreenScroll testID={TALENTS_TEST_IDS.screen}>
          <UnknownClass basePath={TALENTS_PATH} name={classParam} />
        </WowScreenScroll>
      )}
    </>
  );
}
