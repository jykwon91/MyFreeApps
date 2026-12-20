import type { CraftingSpecs } from "@mygamingassistant/api-client/wow/types/craftingSpecs";
import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";

const NOT_CHOSEN = "none";

interface CraftSpecPickerProps {
  specs: CraftingSpecs;
  professionLabel: string;
  /** Null = not chosen yet, which shows every specialization's recipes. */
  value: string | null;
  onChange: (spec: string | null) => void;
}

/** "Your specialization": the route keeps only the recipes you can make with it. */
export default function CraftSpecPicker({ specs, professionLabel, value, onChange }: CraftSpecPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const options = [{ id: NOT_CHOSEN, label: PROFESSIONS_MESSAGES.specNotChosen }, ...specs.choices.map((c) => ({ id: c.id, label: c.label }))];
  return (
    <View style={{ gap: spacing.sm }} testID={PROFESSIONS_TEST_IDS.specs}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
        {PROFESSIONS_MESSAGES.specLegend}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{specs.intro}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((option) => (
          <ChipButton
            accessibilityLabel={`Your ${professionLabel} specialization: ${option.label}`}
            isChecked={option.id === (value ?? NOT_CHOSEN)}
            isSingleChoice
            key={option.id}
            label={option.label}
            onPress={() => onChange(option.id === NOT_CHOSEN ? null : option.id)}
          />
        ))}
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{specs.unlearnWarning}</Text>
    </View>
  );
}
