import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { RAID_DUTIES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidDuties";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { dutyTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import CheckRow from "../checklists/CheckRow";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface RaidDutiesStageProps {
  raid: RaidPrepKey;
  classId: WowClassId;
  ticks: Checklist;
  onToggle: (id: string) => void;
}

/** What the player's class is usually asked to do, one tick each. */
export default function RaidDutiesStage({ raid, classId, ticks, onToggle }: RaidDutiesStageProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RAID_PREP_COPY.dutiesLead}</Text>
      <ProvenanceBadge {...RAID_PREP_PROOF.raidingAdvice} />
      {RAID_DUTIES[classId].map((duty) => {
        const id = dutyTickId(raid, classId, duty.key);
        const label = RAID_PREP_MESSAGES.dutyText(duty.text, duty.spells);
        return <CheckRow isChecked={ticks.checked.has(id)} key={duty.key} label={label} onToggle={() => onToggle(id)} testID={RAID_PREP_TEST_IDS.duty} />;
      })}
    </View>
  );
}
