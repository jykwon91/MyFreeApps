import { MAX_CRAFT_SKILL } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { GOAL_TARGETS, GOAL_TARGET_LABELS, PLANNER_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { clampGoalSkill } from "@mygamingassistant/api-client/wow/lib/goalPlanner/clampGoalSkill";
import { goalDoneText, goalIsDone } from "@mygamingassistant/api-client/wow/lib/goalPlanner/goalDone";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { ProfessionGoal } from "@mygamingassistant/api-client/wow/types/goalPlanner/professionGoal";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { Pressable, Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { GOAL_PLANNER_ICON_SIZE, GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import GameIcon from "../shared/GameIcon";
import OptionPickerField from "../shared/OptionPickerField";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

const TARGET_OPTIONS = GOAL_TARGETS.map((target) => ({ value: String(target), label: GOAL_TARGET_LABELS[`${target}`] }));

interface ProfessionGoalCardProps {
  goal: ProfessionGoal;
  onChange: (change: Partial<Pick<ProfessionGoal, "current" | "target">>) => void;
  onRemove: () => void;
}

/** One profession on the plan: where you are and how far you want to go, and a way to take it off. Every control names the profession. */
export default function ProfessionGoalCard({ goal, onChange, onRemove }: ProfessionGoalCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const label = PLANNER_PROFESSION_LABELS[goal.profession];
  return (
    <View style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }} testID={`${GOAL_PLANNER_TEST_IDS.goalCard}-${goal.profession}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={icons ? professionIcon(goal.profession, icons) : null} kind="profession" size={GOAL_PLANNER_ICON_SIZE.profession} />
        <Text style={{ flex: 1, flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{label}</Text>
        <Pressable
          accessibilityLabel={GOAL_PLANNER_MESSAGES.removeLabel(label)}
          accessibilityRole="button"
          onPress={onRemove}
          style={{ minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
        >
          <X color={colors.mutedForeground} size={fontSize.lg} />
        </Pressable>
      </View>
      <NumberField
        commitOn="end"
        hint={GOAL_PLANNER_MESSAGES.skillHint}
        label={GOAL_PLANNER_MESSAGES.skillLabel(label)}
        max={MAX_CRAFT_SKILL}
        min={0}
        onChange={(value) => onChange({ current: clampGoalSkill(value) })}
        value={goal.current}
      />
      <OptionPickerField
        label={GOAL_PLANNER_MESSAGES.goalLabel(label)}
        onChange={(next) => onChange({ target: Number(next) })}
        options={TARGET_OPTIONS}
        value={String(goal.target)}
      />
      {goalIsDone(goal) ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{goalDoneText(goal)}</Text> : null}
    </View>
  );
}
