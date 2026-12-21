import { AlertBox } from "@platform/ui";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import GearSlotsSkeleton from "@/games/wow-forever/components/gear/GearSlotsSkeleton";
import PreBisPlanView from "@/games/wow-forever/components/preBis/PreBisPlanView";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { useCoveredPicks } from "@mygamingassistant/api-client/wow/hooks/useCoveredPicks";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { useOwnedItems } from "@mygamingassistant/api-client/wow/hooks/useOwnedItems";

/** /wow-forever/pre-bis — the quickest way to a pre-raid set: items, how to get them, dungeon runs, route and enchants. */
export default function WowPreBisPage() {
  const [settings, update, characterDefault] = useGearSettings();
  const data = useGearData();
  const state = usePreBisPlan(data, settings);
  const items = useOwnedItems(settings.classId);
  const covered = useCoveredPicks(data, state.status === "ready" ? state.plan : null, settings);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      <WowPageHeader
        title={PRE_BIS_COPY.title}
        subtitle={PRE_BIS_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <AlertBox variant="info">
        {PRE_BIS_COPY.note}
      </AlertBox>
      <GearSettingsBar settings={settings} onChange={update} preRaid />
      <UseCharacterReset state={characterDefault} />
      {state.status === "loading" ? <GearSlotsSkeleton classId={settings.classId} /> : null}
      {state.status === "error" ? (
        <LoadErrorRetry message={PRE_BIS_COPY.loadError} onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "ready" ? (
        <PreBisPlanView plan={state.plan} faction={settings.faction} warlock={settings.classId === "warlock"} items={items} covered={covered} />
      ) : null}
    </div>
  );
}
