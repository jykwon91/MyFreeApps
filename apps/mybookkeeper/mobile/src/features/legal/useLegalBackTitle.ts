import { useNavigation } from "expo-router";
import { LEGAL_BACK_TITLE_DEFAULT, TABS_ROUTE_NAME } from "../../constants/legal";

/**
 * The back button's title for a legal document: "More" when the tabs are right underneath, since a tab's
 * own title ("Home") isn't where the reader came from. Under any other screen it's left unset, so the
 * screen underneath (the AI-permission panel, the other document) names itself.
 */
export function useLegalBackTitle(): string | undefined {
  const { routes, index } = useNavigation().getState() ?? { routes: [], index: 0 };
  return routes[index - 1]?.name === TABS_ROUTE_NAME ? LEGAL_BACK_TITLE_DEFAULT : undefined;
}
