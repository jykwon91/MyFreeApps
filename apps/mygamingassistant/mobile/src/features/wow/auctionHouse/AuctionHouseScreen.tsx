import { useAuctionFilters } from "@mygamingassistant/api-client/wow/hooks/useAuctionFilters";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useAuctionHouse } from "../../../hooks/useAuctionHouse";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import AuctionHouseView from "./AuctionHouseView";

/**
 * The website's /wow-forever/auction-house page: what any item sells for on one US auction house. The house, order and filters
 * live in the route (replaced as they change); a link's search starts the field off, and what is typed stays on the screen.
 */
export default function AuctionHouseScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [house, setHouse] = useAuctionHouse();
  const { filters, update, clear } = useAuctionFilters();
  const [text, setText] = useLinkedQuery(filters.query);
  return <AuctionHouseView filters={filters} house={house} onClearFilters={clear} onFilters={update} onHouseChange={setHouse} onTextChange={setText} text={text} />;
}
