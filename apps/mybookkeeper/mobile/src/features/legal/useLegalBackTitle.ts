import { useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { TABS_ROUTE_NAME, MORE_TAB } from "../../constants/tabs";
import { routeUnderneath } from "./routeUnderneath";

/**
 * The back button's title for a legal document: "More" when the tabs are right underneath, since a tab's
 * own title ("Home") isn't where the reader came from. Under any other screen it's left unset, so the
 * screen underneath (the AI-permission panel, the other document) names itself. It follows the stack's
 * state, because these are single screens that the stack reorders when a link goes back to one.
 */
export function useLegalBackTitle(): string | undefined {
  const { key } = useRoute();
  const underneath = useNavigationState((state) => routeUnderneath(state, key));
  return underneath === TABS_ROUTE_NAME ? MORE_TAB.title : undefined;
}
