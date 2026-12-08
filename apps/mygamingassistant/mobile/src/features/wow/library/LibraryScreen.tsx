import { useLibrary } from "@mygamingassistant/api-client/wow/hooks/useLibrary";
import { useLibraryFilters } from "@mygamingassistant/api-client/wow/hooks/useLibraryFilters";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import LibraryView from "./LibraryView";

/**
 * The website's /wow-forever/library page: the library books, the cards, the reward for turning books in, and a list of the books found.
 * The item level and "Hide found" live in the route (replaced as they change); a link's search starts the field off, and what is typed
 * stays on the screen. The found ticks are saved on the phone under the website's key.
 */
export default function LibraryScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useLibrary();
  const { filters, update, reset } = useLibraryFilters();
  const [text, setText] = useLinkedQuery(filters.query);
  return <LibraryView filters={filters} onFilters={update} onResetFilters={reset} onTextChange={setText} state={state} text={text} />;
}
