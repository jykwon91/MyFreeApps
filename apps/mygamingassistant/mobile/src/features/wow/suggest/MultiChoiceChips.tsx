import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface MultiChoiceChipsProps<Option extends string> {
  legend: string;
  options: readonly Option[];
  labels: Readonly<Record<Option, string>>;
  value: readonly Option[];
  onChange: (value: Option[]) => void;
  disabled?: boolean;
}

/** Pick any number of values: chips that are ticked or not, wrapping, each a full touch target tall. */
export default function MultiChoiceChips<Option extends string>({ legend, options, labels, value, onChange, disabled = false }: MultiChoiceChipsProps<Option>) {
  const { colors, spacing, fontSize } = useTheme();

  function toggle(option: Option): void {
    if (value.includes(option)) onChange(value.filter((each) => each !== option));
    // In the list's own order, so the same picks always read the same.
    else onChange(options.filter((each) => each === option || value.includes(each)));
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>{legend}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((option) => (
          <ChipButton disabled={disabled} isChecked={value.includes(option)} key={option} label={labels[option]} onPress={() => toggle(option)} />
        ))}
      </View>
    </View>
  );
}
