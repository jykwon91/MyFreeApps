import { useSearchParams } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import RaidPicker from "@/games/wow-forever/components/raidPrep/RaidPicker";
import RaidPrepChecklist from "@/games/wow-forever/components/raidPrep/RaidPrepChecklist";
import RaidPrepSkeleton from "@/games/wow-forever/components/raidPrep/RaidPrepSkeleton";
import RaidPrepSources from "@/games/wow-forever/components/raidPrep/RaidPrepSources";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { useRaidPrep } from "@mygamingassistant/api-client/wow/hooks/useRaidPrep";
import { DEFAULT_RAID } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";

const RAID_PARAM = "raid";

/** /wow-forever/raid-prep — what to do before each raid, by size, for your class and spec. */
export default function WowRaidPrepPage() {
  const [settings, update, characterDefault] = useGearSettings();
  const gear = useGearData();
  const plan = usePreBisPlan(gear, settings);
  const prep = useRaidPrep();
  const [params, setParams] = useSearchParams();
  const raid = RAID_PREP_RAIDS.find((r) => r.key === params.get(RAID_PARAM)) ?? RAID_PREP_RAIDS.find((r) => r.key === DEFAULT_RAID)!;
  const pick = (key: RaidPrepKey) => {
    const next = new URLSearchParams(params);
    next.set(RAID_PARAM, key);
    setParams(next, { replace: true });
  };

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      <WowPageHeader
        title="Raid preparation"
        subtitle="What to do before each raid, in order, for your class and spec."
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <RaidPicker raid={raid.key} onPick={pick} />
      <GearSettingsBar settings={settings} onChange={update} preRaid />
      <UseCharacterReset state={characterDefault} />
      {prep.status === "loading" ? <RaidPrepSkeleton /> : null}
      {prep.status === "error" ? (
        <LoadErrorRetry message="Couldn't load the raid list. Check your connection and try again." onRetry={prep.retry} retrying={prep.retrying} />
      ) : null}
      {prep.status === "ready" ? (
        <>
          <RaidPrepChecklist
            raid={raid}
            prep={prep.data}
            sources={prep.sources}
            settings={settings}
            onChange={update}
            gear={gear}
            plan={plan}
          />
          <RaidPrepSources data={prep.data} />
        </>
      ) : null}
    </div>
  );
}
