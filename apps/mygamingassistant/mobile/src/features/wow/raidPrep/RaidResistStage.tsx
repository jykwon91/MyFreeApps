import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import RaidFactStage from "./RaidFactStage";
import RaidResistGearLoad from "./RaidResistGearLoad";

interface RaidResistStageProps {
  raid: RaidPrepRaid;
  gear: GearDataState;
  settings: GearSettings;
  have: Checklist;
  owned: OwnedItems;
  onToggle: (id: string) => void;
}

/** What Blizzard said about resistance; for a raid with a resistance stat (Onyxia's Lair, fire), the best piece per slot the class can get before raiding. It is worked out only once the stage is open. */
export default function RaidResistStage({ raid, gear, settings, have, owned, onToggle }: RaidResistStageProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <RaidFactStage proof={raid.resistance.proof} text={raid.resistance.text} />
      {raid.resistStat ? <RaidResistGearLoad gear={gear} have={have} onToggle={onToggle} owned={owned} settings={settings} /> : null}
    </View>
  );
}
