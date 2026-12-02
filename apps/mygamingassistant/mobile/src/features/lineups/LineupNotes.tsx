import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LINEUP_DETAIL_MESSAGES } from "../../constants/lineupDetail";

interface LineupNotesProps {
  notes: string;
}

/** The operator's notes on a lineup, set apart under its panes. */
export default function LineupNotes({ notes }: LineupNotesProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {LINEUP_DETAIL_MESSAGES.notesHeading}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{notes}</Text>
    </View>
  );
}
