import { questClassesText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questLineStatus, withImpliedSteps } from "@mygamingassistant/api-client/wow/lib/dungeons/questLineProgress";
import { questSkillText } from "@mygamingassistant/api-client/wow/lib/dungeons/questSkill";
import type { QuestStepState } from "@mygamingassistant/api-client/wow/types/dungeons/questStepState";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import { Chip, useTheme } from "@platform/mobile";
import { memo, useCallback } from "react";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import StepRow from "./StepRow";

interface QuestLineCardProps {
  line: QuestLine;
  /** Each step's state (open, ticked here on this phone, or done on Battle.net), in the line's order. */
  states: readonly QuestStepState[];
  onToggleStep: (line: QuestLine, index: number) => void;
}

/**
 * One line: its dungeon quest(s) (and class), where you are in it, then each step. Where you are counts the steps before any done
 * step as done, since Battle.net can list a later step without the earlier one.
 */
function QuestLineCard({ line, states, onToggleStep }: QuestLineCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const toggle = useCallback((position: number) => onToggleStep(line, position - 1), [line, onToggleStep]);
  const status = questLineStatus(line, withImpliedSteps(line, new Set(line.steps.filter((_, index) => states[index] !== "open").map((step) => step.id))));
  const next = status.nextIndex === null ? null : line.steps[status.nextIndex];
  let statusText: string = BEFORE_YOU_GO_MESSAGES.allDone;
  if (next) {
    const where = next.giver ? BEFORE_YOU_GO_MESSAGES.from(next.giver.name, next.giver.place?.zoneName ?? null) : "";
    const lead = status.doneCount === 0 ? BEFORE_YOU_GO_MESSAGES.notStarted : BEFORE_YOU_GO_MESSAGES.next;
    statusText = `${lead} ${BEFORE_YOU_GO_MESSAGES.stepOf((status.nextIndex ?? 0) + 1, line.steps.length)} · ${next.title}${where}`;
  }
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }}
      testID={DUNGEON_TEST_IDS.line}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {line.titles.join(" · ")}
        {line.steps.length > 1 ? <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{` · ${BEFORE_YOU_GO_MESSAGES.steps(line.steps.length)}`}</Text> : null}
      </Text>
      {line.classes.length > 0 || line.skill ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {line.classes.length > 0 ? <Chip label={BEFORE_YOU_GO_MESSAGES.classOnly(questClassesText(line))} /> : null}
          {line.skill ? <Chip label={BEFORE_YOU_GO_MESSAGES.skillOnly(questSkillText(line.skill))} /> : null}
        </View>
      ) : null}
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={`${DUNGEON_TEST_IDS.line}-status`}>
        {statusText}
      </Text>
      <View>
        {line.steps.map((step, index) => (
          <StepRow
            isNext={status.nextIndex === index}
            key={step.id}
            of={line.steps.length}
            onToggle={toggle}
            position={index + 1}
            state={states[index]}
            step={step}
          />
        ))}
      </View>
    </View>
  );
}

/** A card is drawn again only when its line, its tick handler or one of its steps' states changed. */
export default memo(QuestLineCard, (before, after) => before.line === after.line && before.onToggleStep === after.onToggleStep && sameStates(before.states, after.states));

function sameStates(a: readonly QuestStepState[], b: readonly QuestStepState[]): boolean {
  return a.length === b.length && a.every((state, index) => state === b[index]);
}
