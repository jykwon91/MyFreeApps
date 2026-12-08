import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ExplorerAddonCard from "@/games/wow-forever/components/explorerAddon/ExplorerAddonCard";
import LegacyNote from "@/games/wow-forever/components/legacy/LegacyNote";
import LegacyPlannerView from "@/games/wow-forever/components/legacy/LegacyPlannerView";
import LegacySkeleton from "@/games/wow-forever/components/legacy/LegacySkeleton";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useLegacy } from "@mygamingassistant/api-client/wow/hooks/useLegacy";

/** /wow-forever/legacy — plan a character's Legacy talents, tick off the challenges and see the account rank rewards. */
export default function WowLegacyPage() {
  useDocumentTitle("Legacy planner · WoW Forever");
  const state = useLegacy();
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-6xl">
      <WowPageHeader
        title="Legacy planner"
        subtitle={LEGACY_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <LegacyNote />
      <ExplorerAddonCard />
      {state.status === "error" ? (
        <LoadErrorRetry message={LEGACY_COPY.loadFailed} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "ready" ? <LegacyPlannerView data={state.data} /> : null}
      {state.status === "loading" ? <LegacySkeleton /> : null}
    </div>
  );
}
