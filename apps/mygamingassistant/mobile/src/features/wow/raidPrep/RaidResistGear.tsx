import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import RaidResistPick from "./RaidResistPick";

interface RaidResistGearProps {
  plan: PreBisPlan;
  have: Checklist;
  owned: OwnedItems;
  onToggle: (id: string) => void;
}

/** Per slot, the fire resistance piece this class can get before raiding, and how. */
export default function RaidResistGear({ plan, have, owned, onToggle }: RaidResistGearProps) {
  const { colors, spacing, fontSize } = useTheme();
  const picks = plan.slots.flatMap((slot) => (slot.pick ? [{ label: slot.label, choice: slot.pick }] : []));
  if (picks.length === 0) return <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RAID_PREP_COPY.resistNone}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RAID_PREP_COPY.resistLead}</Text>
      {picks.map(({ label, choice }) => (
        <RaidResistPick choice={choice} key={label} have={have} onToggle={onToggle} label={label} owned={owned} plan={plan} />
      ))}
    </View>
  );
}
