import { CRATES_FILE } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesData";
import { useCrateView } from "@mygamingassistant/api-client/wow/hooks/useCrateView";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useAuctionHouse } from "../../../hooks/useAuctionHouse";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import CratesView from "./CratesView";

/**
 * The website's /wow-forever/crates page: every Waylaid Crate with what it and its cheapest bundle cost on one auction house.
 * The house, tier and order live in the route (replaced as they change); a link's search starts the field off, and what is typed
 * stays on the screen.
 */
export default function CratesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [house, setHouse] = useAuctionHouse();
  const { view, setFilters, setSort, clearFilters } = useCrateView();
  const [text, setText] = useLinkedQuery(view.filters.query);
  return (
    <CratesView
      file={CRATES_FILE}
      filters={view.filters}
      house={house}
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
