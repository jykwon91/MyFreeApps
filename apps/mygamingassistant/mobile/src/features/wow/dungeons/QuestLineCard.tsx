import { questClassesText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questLineStatus, withImpliedSteps } from "@mygamingassistant/api-client/wow/lib/dungeons/questLineProgress";
import { questSkillText } from "@mygamingassistant/api-client/wow/lib/dungeons/questSkill";
import { questStepState } from "@mygamingassistant/api-client/wow/lib/dungeons/questStepState";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import StepRow from "./StepRow";

interface QuestLineCardProps {
  line: QuestLine;
  /** Ticked here, on this phone. */
  done: ReadonlySet<number>;
  /** Completed on Battle.net (empty without a character). */
  battleNet: ReadonlySet<number>;
  onToggleStep: (line: QuestLine, index: number) => void;
}

/**
 * One line: its dungeon quest(s) (and class), where you are in it, then each step. Where you are counts the steps before any done
 * step as done, since Battle.net can list a later step without the earlier one.
 */
export default function QuestLineCard({ line, done, battleNet, onToggleStep }: QuestLineCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isDone = (id: number) => questStepState(id, done, battleNet) !== "open";
  const status = questLineStatus(line, withImpliedSteps(line, new Set(line.steps.map((step) => step.id).filter(isDone))));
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
      <Text accessibilityLiveRegion="polite" style={{ fontSize: fontSize.md, color: colors.foreground }} testID={`${DUNGEON_TEST_IDS.line}-status`}>
        {statusText}
      </Text>
      <View>
        {line.steps.map((step, index) => (
          <StepRow
            isNext={status.nextIndex === index}
            key={step.id}
            of={line.steps.length}
            onToggle={() => onToggleStep(line, index)}
            position={index + 1}
            state={questStepState(step.id, done, battleNet)}
            step={step}
          />
        ))}
      </View>
    </View>
  );
}
