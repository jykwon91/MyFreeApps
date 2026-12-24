import { PLANNER_PROFESSIONS, PLANNER_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { PlannerProfession } from "@mygamingassistant/api-client/wow/types/goalPlanner/plannerProfession";
import { ChipButton, useLargeText, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOAL_PLANNER_ICON_SIZE, GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface ProfessionGoalPickerProps {
  chosen: ReadonlySet<PlannerProfession>;
  onAdd: (profession: PlannerProfession) => void;
}

/** One chip per profession not on the plan yet; nothing once every one is. */
export default function ProfessionGoalPicker({ chosen, onAdd }: ProfessionGoalPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLarge = useLargeText();
  const icons = useWowIconFileContext();
  const left = PLANNER_PROFESSIONS.filter((profession) => !chosen.has(profession));
  if (!left.length) return null;
  return (
    <View style={{ gap: spacing.sm }} testID={GOAL_PLANNER_TEST_IDS.addProfession}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>{GOAL_PLANNER_TEXT.addProfession}</Text>
      {/* A long name breaks mid-word in a chip at the largest text sizes: each gets the full width then. */}
      <View style={{ flexDirection: isLarge ? "column" : "row", flexWrap: "wrap", gap: spacing.sm }} testID={GOAL_PLANNER_TEST_IDS.addChips}>
        {left.map((profession) => (
          <ChipButton
            accessibilityLabel={GOAL_PLANNER_MESSAGES.addLabel(PLANNER_PROFESSION_LABELS[profession])}
            icon={<GameIcon icon={icons ? professionIcon(profession, icons) : null} kind="profession" size={GOAL_PLANNER_ICON_SIZE.row} />}
            key={profession}
            label={PLANNER_PROFESSION_LABELS[profession]}
            onPress={() => onAdd(profession)}
          />
        ))}
      </View>
    </View>
  );
}
