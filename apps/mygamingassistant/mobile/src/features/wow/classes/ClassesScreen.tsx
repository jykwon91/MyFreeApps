import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import ClassList from "../shared/ClassList";
import WowScreenScroll from "../shared/WowScreenScroll";

/** The website's /wow-forever/classes page: the nine classes with their icon, name and roles. */
export default function ClassesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowScreenScroll testID="wow-classes">
      <ClassList />
    </WowScreenScroll>
  );
}
