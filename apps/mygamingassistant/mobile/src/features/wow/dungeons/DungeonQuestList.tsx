import { questsForFaction } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import DungeonQuestRow from "./DungeonQuestRow";

interface DungeonQuestListProps {
  dungeon: Pick<Dungeon, "quests">;
  faction: PlayerFaction;
}

/**
 * The dungeon's quests for the faction the switch says, shut under a summary: each row opens that quest's page, which already shows
 * its giver, line, objectives and rewards. With none, just the empty line.
 */
export default function DungeonQuestList({ dungeon, faction }: DungeonQuestListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const shown = questsForFaction(dungeon.quests, faction);
  if (shown.length === 0) {
    const empty = dungeon.quests.length === 0 ? DUNGEONS_MESSAGES.questsEmpty.none : DUNGEONS_MESSAGES.questsEmpty.noneForFaction;
    return (
      <View testID={DUNGEON_TEST_IDS.quests}>
        <SectionCard title={DUNGEONS_MESSAGES.quests}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{empty}</Text>
        </SectionCard>
      </View>
    );
  }
  const summary = DUNGEONS_MESSAGES.questsSummary(shown.length, FACTION_NAME[faction]);
  return (
    <FoldingSection actionLabel={`${DUNGEONS_MESSAGES.quests}, ${summary}`} summary={summary} testID={DUNGEON_TEST_IDS.quests} title={DUNGEONS_MESSAGES.quests}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DUNGEONS_MESSAGES.everyQuestInFiles}</Text>
        <ProvenanceBadge provenance={PROVENANCE.client} />
      </View>
      <View>
        {shown.map((quest) => (
          <DungeonQuestRow key={quest.id} quest={quest} faction={faction} />
        ))}
      </View>
    </FoldingSection>
  );
}
