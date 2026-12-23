import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { loadResistGear } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import RaidPlanGate from "./RaidPlanGate";
import RaidResistGear from "./RaidResistGear";
import RaidResistSkeleton from "./RaidResistSkeleton";

interface RaidResistGearLoadProps {
  gear: GearDataState;
  settings: GearSettings;
  have: Checklist;
  owned: OwnedItems;
  onToggle: (id: string) => void;
}

/** Works out the resistance gear for the class (a plan of its own, so only once the stage is open), with an outline while it loads and a way to try again. */
export default function RaidResistGearLoad({ gear, settings, have, owned, onToggle }: RaidResistGearLoadProps) {
  const state = usePreBisPlan(gear, settings, loadResistGear);
  return (
    <RaidPlanGate errorMessage={RAID_PREP_COPY.resistLoadError} loadingView={<RaidResistSkeleton />} state={state}>
      {(plan) => <RaidResistGear have={have} onToggle={onToggle} owned={owned} plan={plan} />}
    </RaidPlanGate>
  );
}
