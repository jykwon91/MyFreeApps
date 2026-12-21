import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import GearResults from "@/games/wow-forever/components/gear/GearResults";
import GearSlotsSkeleton from "@/games/wow-forever/components/gear/GearSlotsSkeleton";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import SettledStatus from "@/games/wow-forever/components/shared/SettledStatus";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { gearHeading } from "@mygamingassistant/api-client/wow/gear/gearHeading";
import { useGearPageRanking } from "@mygamingassistant/api-client/wow/hooks/useGearPageRanking";
import { gearStatusMessage } from "@mygamingassistant/api-client/wow/lib/gear/gearStatusMessage";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

interface GearRankingSectionProps {
  settings: GearSettings;
  state: GearDataState;
}

/** The "While leveling" / "Level 60 (pre-raid)" tables: top items per slot for the settings. */
export default function GearRankingSection({ settings, state }: GearRankingSectionProps) {
  const page = useGearPageRanking(settings, state);
  const { ranking, level, leveling } = page;

  return (
    <>
      <SettledStatus message={gearStatusMessage(settings, state, page)} />
      {state.status === "error" ? (
        <LoadErrorRetry message={GEAR_COPY.itemsLoadError} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "loading" ? <GearSlotsSkeleton classId={settings.classId} /> : null}
      {state.status === "ready" && level === null ? <EmptyStateNote message={GEAR_COPY.enterLevel} /> : null}
      {ranking && level !== null ? (
        <GearResults
          ranking={ranking}
          heading={gearHeading(settings, level, leveling)}
          leveling={leveling}
          clientBuild={state.status === "ready" ? state.gear.clientBuild : ""}
        />
      ) : null}
    </>
  );
}
