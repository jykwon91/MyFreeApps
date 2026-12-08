import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useQuestsDone } from "@mygamingassistant/api-client/wow/hooks/useQuestsDone";
import { questLines } from "@mygamingassistant/api-client/wow/lib/dungeons/questLines";
import { questStepState } from "@mygamingassistant/api-client/wow/lib/dungeons/questStepState";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import type { BattleNetTicks } from "../../../hooks/useBattleNetTicks";
import ClearTicksButton from "../checklists/ClearTicksButton";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import BattleNetQuestsLine from "./BattleNetQuestsLine";
import QuestLineCard from "./QuestLineCard";
import { useQuestLineTicks } from "./useQuestLineTicks";

interface BeforeYouGoProps {
  dungeon: Pick<Dungeon, "quests">;
  faction: PlayerFaction;
  ticks: BattleNetTicks;
}

/**
 * Every quest to pick up for the dungeon's quests (for the faction the switch above says): one card per line, the quests before it
 * included, each step with a tick box. The ticks are the one list saved on this phone; quests the selected character completed are
 * ticked from Battle.net. Nothing to pick up = no section.
 */
export default function BeforeYouGo({ dungeon, faction, ticks }: BeforeYouGoProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { done } = useQuestsDone();
  const { toggleStep, clearManual } = useQuestLineTicks(ticks.ids);
  const lines = useMemo(() => questLines(dungeon.quests, faction), [dungeon.quests, faction]);
  if (lines.length === 0) return null;
  const steps = lines.flatMap((line) => line.steps);
  const states = lines.map((line) => line.steps.map((step) => questStepState(step.id, done, ticks.ids)));
  // Only ticks that clearing would visibly undo: a quest Battle.net also has stays ticked anyway.
  const manualCount = states.flat().filter((state) => state === "manual").length;
  return (
    <View testID={DUNGEON_TEST_IDS.beforeYouGo}>
      <SectionCard title={BEFORE_YOU_GO_MESSAGES.heading}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{BEFORE_YOU_GO_MESSAGES.intro}</Text>
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </View>
        <BattleNetQuestsLine ticks={ticks} />
        <View style={{ gap: spacing.md }}>
          {lines.map((line, index) => (
            <QuestLineCard key={line.id} line={line} onToggleStep={toggleStep} states={states[index]} />
          ))}
        </View>
        {manualCount > 0 ? <ClearTicksButton label={BEFORE_YOU_GO_MESSAGES.clear} onPress={() => clearManual(steps)} testID={`${DUNGEON_TEST_IDS.beforeYouGo}-clear`} /> : null}
      </SectionCard>
    </View>
  );
}
