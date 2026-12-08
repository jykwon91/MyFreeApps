import { useRareFilters } from "@mygamingassistant/api-client/wow/hooks/useRareFilters";
import { useRares } from "@mygamingassistant/api-client/wow/hooks/useRares";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import RaresView from "./RaresView";

/**
 * The website's /wow-forever/rares page: the rare and rare elite creatures, where they spawn, what they drop, a `/target` macro and a
 * list to tick. The zone and the filters live in the route (replaced as they change); the seen / killed ticks are saved on the phone
 * under the website's key.
 */
export default function RaresScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useRares();
  const { filters, update, reset } = useRareFilters();
  return <RaresView filters={filters} onFilters={update} onResetFilters={reset} state={state} />;
}
