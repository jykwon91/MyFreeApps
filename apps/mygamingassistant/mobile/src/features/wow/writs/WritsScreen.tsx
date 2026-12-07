import { WRITS_FILE } from "@mygamingassistant/api-client/wow/data/professions/writs/writsData";
import { useWritView } from "@mygamingassistant/api-client/wow/hooks/useWritView";
import { knownLocations } from "@mygamingassistant/api-client/wow/lib/writs/writFacets";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useAuctionHouse } from "../../../hooks/useAuctionHouse";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WritsView from "./WritsView";

const LOCATIONS = knownLocations(WRITS_FILE.turnIns);

/**
 * The website's /wow-forever/writs page: every Craftsman's Writ with what it and the item it asks for cost on one auction house.
 * The house, tier, filters and order live in the route (replaced as they change); a link's search starts the field off, and what
 * is typed stays on the screen.
 */
export default function WritsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [house, setHouse] = useAuctionHouse();
  const { view, setFilters, setSort, clearFilters } = useWritView(LOCATIONS);
  const [text, setText] = useLinkedQuery(view.filters.query);
  return (
    <WritsView
      file={WRITS_FILE}
      filters={view.filters}
      house={house}
      locations={LOCATIONS}
      onClearFilters={clearFilters}
      onFilters={setFilters}
      onHouseChange={setHouse}
      onSort={setSort}
      onTextChange={setText}
      sort={view.sort}
      text={text}
    />
  );
}
