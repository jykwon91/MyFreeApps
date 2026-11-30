import { Text } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { OptionSheetEmptyProps } from "../types/OptionSheetEmptyProps";

/** What an empty OptionSheet shows: its own content if given, otherwise its empty text, otherwise nothing. */
export default function OptionSheetEmpty({ emptyText, emptyContent }: OptionSheetEmptyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (emptyContent) return <>{emptyContent}</>;
  if (!emptyText) return null;
  return <Text style={{ padding: spacing.lg, fontSize: fontSize.md, color: colors.mutedForeground }}>{emptyText}</Text>;
}
