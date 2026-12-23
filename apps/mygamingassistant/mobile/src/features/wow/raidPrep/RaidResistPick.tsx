import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { fireResistance } from "@mygamingassistant/api-client/wow/lib/raidPrep/fireResistance";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisChoice } from "@mygamingassistant/api-client/wow/types/preBis/preBisChoice";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { RAID_PREP_ITEM_ICON_SIZE, RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import PreBisChoiceView from "../preBis/PreBisChoiceView";
import PreBisTick from "../preBis/PreBisTick";
import TextLink from "../shared/TextLink";

interface RaidResistPickProps {
  label: string;
  choice: PreBisChoice;
  plan: PreBisPlan;
  have: Checklist;
  owned: OwnedItems;
  onToggle: (id: string) => void;
}

/** One slot's fire resistance piece: the item and its fire resistance, a tick for having it, and every way to get it behind "How to get it". */
export default function RaidResistPick({ label, choice, plan, have, owned, onToggle }: RaidResistPickProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const { item } = choice.ranked;
  const id = String(item.id);
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.resistItem}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{label}</Text>
      <ItemNameWithIcon itemId={item.id} name={item.name} size={RAID_PREP_ITEM_ICON_SIZE} weight="600" />
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RAID_PREP_COPY.fireResist(fireResistance(item))}</Text>
      <PreBisTick isChecked={have.checked.has(id)} name={item.name} onToggle={() => onToggle(id)} status={ownershipStatus(owned, item.id)} />
      <TextLink accessibilityLabel={RAID_PREP_MESSAGES.resistHowTo(item.name)} isExpanded={isOpen} label={RAID_PREP_COPY.howToGet} onPress={() => setIsOpen(!isOpen)} />
      {isOpen ? <PreBisChoiceView choice={choice} plan={plan} withName={false} /> : null}
    </View>
  );
}
