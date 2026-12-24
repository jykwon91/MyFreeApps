import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { planNoteIsWarning } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planNoteIsWarning";
import type { PlanNote } from "@mygamingassistant/api-client/wow/types/goalPlanner/planNote";
import { useTheme } from "@platform/mobile";
import Info from "lucide-react-native/icons/info";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { Text, View } from "react-native";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";

/** What the plan couldn't do or can't count on: a warning's triangle for what stops it working as written, an "i" for the rest (the picture is decoration). */
export default function GoalPlanNotes({ notes }: { notes: readonly PlanNote[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  if (!notes.length) return null;
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOAL_PLANNER_TEST_IDS.notes}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {GOAL_PLANNER_TEXT.notesHeading}
      </Text>
      {notes.map((note) => {
        const Icon = planNoteIsWarning(note.kind) ? TriangleAlert : Info;
        return (
          <View key={note.text} style={{ flexDirection: "row", gap: spacing.sm }} testID={GOAL_PLANNER_TEST_IDS.note}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingTop: spacing.xs }}>
              <Icon color={colors.mutedForeground} size={fontSize.md} />
            </View>
            <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{note.text}</Text>
          </View>
        );
      })}
    </View>
  );
}
