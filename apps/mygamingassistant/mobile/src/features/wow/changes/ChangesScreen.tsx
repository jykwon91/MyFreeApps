import { useChangeFilters } from "@mygamingassistant/api-client/wow/hooks/useChangeFilters";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import ChangesView from "./ChangesView";

/**
 * The website's /wow-forever/changes page: what Forever changed from Classic, a category at a time. The category, class and "since"
 * switch live in the route (replaced as they change); a link's search starts the field off, and what is typed stays on the screen.
 */
export default function ChangesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [filters, update] = useChangeFilters();
  const [text, setText] = useLinkedQuery(filters.query);
  return <ChangesView filters={filters} onChange={update} onTextChange={setText} text={text} />;
}
