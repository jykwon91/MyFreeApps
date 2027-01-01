import { ENCHANT_SLOTS, type EnchantSlot } from "@mygamingassistant/api-client/wow/crafting/cheapestRoute";
import { CRAFT_PRICES_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftPricesCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import CheckRow from "../checklists/CheckRow";

interface CraftSlotChecklistProps {
  excluded: ReadonlySet<EnchantSlot>;
  onToggle: (slot: EnchantSlot, allowed: boolean) => void;
}

/** "Gear you can enchant": an enchant needs an item in that slot to go on, so untick a slot you have nothing for. */
export default function CraftSlotChecklist({ excluded, onToggle }: CraftSlotChecklistProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.slots}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {CRAFT_PRICES_COPY.slotsTitle}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CRAFT_PRICES_COPY.slotsNote}</Text>
      {ENCHANT_SLOTS.map((slot) => (
        <CheckRow isChecked={!excluded.has(slot)} key={slot} label={slot} onToggle={() => onToggle(slot, excluded.has(slot))} />
      ))}
    </View>
  );
}
