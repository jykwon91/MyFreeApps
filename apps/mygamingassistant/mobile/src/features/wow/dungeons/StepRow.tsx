import { questLevelText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { QuestStepState } from "@mygamingassistant/api-client/wow/types/dungeons/questStepState";
import type { QuestPickup } from "@mygamingassistant/api-client/wow/types/dungeons/questPickup";
import { formatMapCoords } from "@mygamingassistant/api-client/wow/worldMap/routeDistance";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import TickBox from "../checklists/TickBox";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface StepRowProps {
  step: QuestPickup;
  /** Its number in the line (1 = first), and how many the line has. */
  position: number;
  of: number;
  state: QuestStepState;
  /** True for the next step to do. */
  isNext: boolean;
  /** Told which step (its position, 1 = first) was tapped; the same function for every row of a line. */
  onToggle: (position: number) => void;
}

/** "from Gryan Stoutmantle · Westfall · 56.3, 47.5". */
function giverText(step: QuestPickup): string {
  const { giver } = step;
  if (!giver) return BEFORE_YOU_GO_MESSAGES.noGiver;
  const place = giver.place ? [giver.place.zoneName, giver.place.subzone, formatMapCoords(giver.place.x, giver.place.y)].filter(Boolean).join(" · ") : "";
  return [BEFORE_YOU_GO_MESSAGES.from(giver.name, null).trim(), giver.insideDungeon ? BEFORE_YOU_GO_MESSAGES.insideDungeon : "", place].filter(Boolean).join(" · ");
}

/**
 * One step of a quest line: a tick box of its own (read as "Step 2 of 4, The Defias Brotherhood"), the quest's title as a link to its
 * page, and who gives it and where. A step done on Battle.net is ticked, can't be changed, and says so in words.
 */
function StepRow({ step, position, of, state, isNext, onToggle }: StepRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = BEFORE_YOU_GO_MESSAGES.stepLabel(position, of, step.title);
  const level = questLevelText(step);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }} testID={DUNGEON_TEST_IDS.step}>
      <TickBox
        accessibilityLabel={label}
        hint={state === "battleNet" ? BEFORE_YOU_GO_MESSAGES.battleNetHint : undefined}
        isChecked={state !== "open"}
        isDisabled={state === "battleNet"}
        onToggle={() => onToggle(position)}
      />
      <View style={{ flex: 1 }}>
        <WowLink fallback={<Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{step.title}</Text>} href={questPageHref(step.id)}>
          {(open) => <TextLink accessibilityLabel={BEFORE_YOU_GO_MESSAGES.stepLinkLabel(step.title, level)} label={`${position}. ${step.title}`} onPress={open} />}
        </WowLink>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{level}</Text>
          {state === "battleNet" ? <Chip label={BEFORE_YOU_GO_MESSAGES.battleNetChip} /> : null}
          {isNext ? <Chip label={BEFORE_YOU_GO_MESSAGES.nextChip} /> : null}
          {step.dungeonQuest ? <Chip label={BEFORE_YOU_GO_MESSAGES.dungeonQuest} /> : null}
        </View>
        {state === "battleNet" ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{BEFORE_YOU_GO_MESSAGES.battleNetHint}</Text> : null}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{giverText(step)}</Text>
      </View>
    </View>
  );
}

export default memo(StepRow);
