import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ReputationNote from "@/games/wow-forever/components/reputation/ReputationNote";
import ReputationRewardsList from "@/games/wow-forever/components/reputation/ReputationRewardsList";
import ReputationSkeleton from "@/games/wow-forever/components/reputation/ReputationSkeleton";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { REPUTATION_STATUS, REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useReputation } from "@mygamingassistant/api-client/wow/hooks/useReputation";

/** /wow-forever/reputation — items and recipes locked behind a faction standing: where to get them and who they're for. */
export default function WowReputationPage() {
  useDocumentTitle("Reputation rewards · WoW Forever");
  const state = useReputation();
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader
        title={REPUTATION_TEXT.title}
        subtitle={REPUTATION_TEXT.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <ReputationNote />
      {state.status === REPUTATION_STATUS.error ? (
        <LoadErrorRetry message={REPUTATION_TEXT.loadError} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === REPUTATION_STATUS.ready ? <ReputationRewardsList data={state.data} items={state.items} equipStats={state.equipStats} /> : null}
      {state.status === REPUTATION_STATUS.loading ? <ReputationSkeleton /> : null}
    </div>
  );
}
