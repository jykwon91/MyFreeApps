import { useQuestIndex } from "@mygamingassistant/api-client/wow/hooks/useQuestIndex";
import { useQuestList } from "@mygamingassistant/api-client/wow/hooks/useQuestList";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import QuestsView from "./QuestsView";

/**
 * The website's /wow-forever/quests page: every quest the Forever client knows, searched by name and filtered by zone, faction and
 * level. The zone and the filters live in the route (replaced as they change); what is typed stays on the screen.
 */
export default function QuestsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useQuestIndex();
  const { filter, updateFilter } = useQuestList();
  return <QuestsView filter={filter} onFilter={updateFilter} state={state} />;
}
