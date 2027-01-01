import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { PRE_BIS_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { missingPicks } from "@mygamingassistant/api-client/wow/lib/raidPrep/missingPicks";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { useTheme, useToast } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHECKLIST_MESSAGES } from "../../../constants/wowChecklists";
import { PRE_BIS_ITEM_ICON_SIZE } from "../../../constants/wowPreBis";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import PreBisTick from "../preBis/PreBisTick";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface RaidGearStageProps {
  plan: PreBisPlan;
  have: Checklist;
  owned: OwnedItems;
  /** Saves the tick and hands back the way to take it back. */
  onToggle: (id: string) => () => void;
}

/** The pre-raid best-in-slot items still missing, sharing the Pre-raid BiS screen's ticks. */
export default function RaidGearStage({ plan, have, owned, onToggle }: RaidGearStageProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { showToast } = useToast();
  const missing = missingPicks(plan, have.checked, owned);
  const body = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={body}>{RAID_PREP_COPY.gearHowBefore}</Text>
      <WowLink href={PRE_BIS_PATH}>{(open) => <TextLink label={RAID_PREP_COPY.gearHowLink} onPress={open} />}</WowLink>
      {missing.length === 0 ? <Text style={body}>{RAID_PREP_COPY.everyPick}</Text> : null}
      {missing.map(({ label, item }) => (
        <View key={label} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.gearMissing}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{label}</Text>
          <ItemNameWithIcon itemId={item.id} name={item.name} size={PRE_BIS_ITEM_ICON_SIZE} />
          <PreBisTick isChecked={false} name={item.name} onToggle={() => {
              const undo = onToggle(String(item.id));
              showToast(RAID_PREP_MESSAGES.gearTicked(item.name), "success", { label: CHECKLIST_MESSAGES.undo, accessibilityHint: CHECKLIST_MESSAGES.undoHint, onPress: undo });
            }} status={ownershipStatus(owned, item.id)} />
        </View>
      ))}
    </View>
  );
}
