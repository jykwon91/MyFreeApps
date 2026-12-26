import { LabelValueRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { MoneyHint } from "../../types/MoneyHint";

interface InvestmentsMissingRowProps {
  label: string;
  /** What stands where the figure would be, in words: a missing amount is never shown as zero. */
  value: string;
  /** The name in the main text colour, for a holding whose name is what is read first. */
  isLabelStrong?: boolean;
  hint?: MoneyHint;
  testID?: string;
}

/** A name with words in place of a figure that isn't there; a screen reader hears the name, the words, then the hint. */
export default function InvestmentsMissingRow({ label, value, isLabelStrong = false, hint, testID }: InvestmentsMissingRowProps) {
  const { colors, fontSize } = useTheme();
  return (
    <View accessibilityLabel={`${label}, ${value}${hint ? `. ${hint.spoken}` : ""}`} accessible testID={testID}>
      <LabelValueRow accessible={false} label={label} labelTone={isLabelStrong ? "foreground" : "muted"} value={value} />
      {hint ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{hint.shown}</Text> : null}
    </View>
  );
}
