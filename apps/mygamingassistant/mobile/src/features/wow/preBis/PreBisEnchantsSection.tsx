import { PRE_BIS_NO_AUGMENT_NOTES } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { enchantHaveId } from "@mygamingassistant/api-client/wow/lib/preBis/preBisPlanView";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_MESSAGES, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import PriceStatusLine from "../prices/PriceStatusLine";
import PreBisEnchantView from "./PreBisEnchantView";
import PreBisTick from "./PreBisTick";

interface PreBisEnchantsSectionProps {
  plan: PreBisPlan;
  have: Checklist;
  onToggle: (id: string) => void;
  /** Leaves out the section's own heading, where something around it already says "Enchants" (a numbered stage). */
  hideHeading?: boolean;
}

/** The best pre-raid enchant per slot with a cheaper one, the slots that have none, and weapon oils (consumables). */
export default function PreBisEnchantsSection({ plan, have, onToggle, hideHeading = false }: PreBisEnchantsSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  const heading = { fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground } as const;
  return (
    <View style={{ gap: spacing.md }}>
      {hideHeading ? null : (
        <Text accessibilityRole="header" style={heading}>
          {PRE_BIS_COPY.sections.enchants.heading}
        </Text>
      )}
      <PriceStatusLine withoutPrices={PRE_BIS_MESSAGES.withoutPrices} />
      {plan.enchants.map(({ slot, best, cheaper, raidOnlyName }) => (
        <View key={slot} style={card} testID={PRE_BIS_TEST_IDS.enchant}>
          <Text accessibilityRole="header" style={heading}>
            {slot}
          </Text>
          <PreBisTick isChecked={have.checked.has(enchantHaveId(best.recipe.spell))} name={best.recipe.name} onToggle={() => onToggle(enchantHaveId(best.recipe.spell))} />
          <PreBisEnchantView enchant={best} plan={plan} />
          {raidOnlyName ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PRE_BIS_COPY.raidOnlyEnchant(raidOnlyName)}</Text> : null}
          {cheaper ? (
            <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
              <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
                {PRE_BIS_COPY.cheaper}
              </Text>
              <PreBisEnchantView enchant={cheaper} plan={plan} />
            </View>
          ) : null}
        </View>
      ))}
      {PRE_BIS_NO_AUGMENT_NOTES.map((note) => (
        <Text key={note.slot} style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
          <Text style={{ fontWeight: "600" }}>{note.slot}:</Text> {note.note}
        </Text>
      ))}
      {plan.oils.length > 0 ? (
        <View style={card} testID={PRE_BIS_TEST_IDS.oils}>
          <Text accessibilityRole="header" style={{ ...heading, fontSize: fontSize.md }}>
            {PRE_BIS_COPY.oilsHeading}
          </Text>
          {plan.oils.map((oil) => (
            <PreBisEnchantView enchant={oil} key={oil.recipe.spell} plan={plan} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
