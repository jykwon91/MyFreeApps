import { useMemo } from "react";
import { AlertBox } from "@platform/ui";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import GearSlotsSkeleton from "@/games/wow-forever/components/gear/GearSlotsSkeleton";
import PreBisPlanView from "@/games/wow-forever/components/preBis/PreBisPlanView";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";

/** /wow-forever/pre-bis — the quickest way to a pre-raid set: items, how to get them, dungeon runs, route and enchants. */
export default function WowPreBisPage() {
  const [settings, update, characterDefault] = useGearSettings();
  const data = useGearData();
  const state = usePreBisPlan(data, settings);
  const [player] = usePlayerSettings();
  const { character } = useSelectedCharacter();
  const worn = useMemo(
    () => new Set(character && player.classId === settings.classId ? character.items.map((i) => String(i.item_id)) : []),
    [character, player.classId, settings.classId],
  );

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      <WowPageHeader
        title="Pre-raid BiS plan"
        subtitle="Your best gear and enchants before raiding, every way to get each, and the order to do it in."
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <AlertBox variant="info">
        Ranked with Classic&apos;s Pawn stat weights (Forever hasn&apos;t published its own). Drops, quest chains and vendors are Classic data;
        items, recipes and enchants are from the Forever game files. Tick what you have and the runs and route update.
      </AlertBox>
      <GearSettingsBar settings={settings} onChange={update} preRaid />
      <UseCharacterReset state={characterDefault} />
      {state.status === "loading" ? <GearSlotsSkeleton classId={settings.classId} /> : null}
      {state.status === "error" ? (
        <LoadErrorRetry message="Couldn't load the plan. Check your connection and try again." onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === "ready" ? <PreBisPlanView plan={state.plan} faction={settings.faction} warlock={settings.classId === "warlock"} worn={worn} /> : null}
    </div>
  );
}
