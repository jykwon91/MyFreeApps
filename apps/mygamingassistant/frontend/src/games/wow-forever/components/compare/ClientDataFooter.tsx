import { useClientItems } from "@mygamingassistant/api-client/wow/hooks/useClientItems";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";

/** The game-file build and attribution, once for the whole page. */
export default function ClientDataFooter() {
  const state = useClientItems();
  if (state.status !== "ready") return null;
  return (
    <p className="text-xs text-muted-foreground">
      {COMPARE_COPY.clientData(state.list.attribution, state.list.clientBuild)}
    </p>
  );
}
