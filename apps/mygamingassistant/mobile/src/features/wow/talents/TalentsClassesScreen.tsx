import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import ClassList from "../shared/ClassList";
import WowScreenScroll from "../shared/WowScreenScroll";

/** The website's /wow-forever/talents page: pick a class to plan its talents. */
export default function TalentsClassesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowScreenScroll testID={TALENTS_TEST_IDS.classes}>
      <ClassList basePath={TALENTS_PATH} />
    </WowScreenScroll>
  );
}
