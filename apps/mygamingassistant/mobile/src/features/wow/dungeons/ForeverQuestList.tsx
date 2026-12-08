import { questsForFaction } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import ForeverQuestRow from "./ForeverQuestRow";

interface ForeverQuestListProps {
  dungeon: Pick<Dungeon, "foreverQuests">;
  faction: PlayerFaction;
}

/** A new Forever dungeon's quests, from Blizzard's Game Data API, for the faction the switch says. The API gives no level, giver or objective. */
export default function ForeverQuestList({ dungeon, faction }: ForeverQuestListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const copy = DUNGEONS_MESSAGES.foreverQuests;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const shown = questsForFaction(dungeon.foreverQuests, faction);
  if (shown.length === 0) {
    return (
      <View testID={DUNGEON_TEST_IDS.quests}>
        <SectionCard title={copy.heading}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{dungeon.foreverQuests.length === 0 ? copy.none : copy.noneForFaction}</Text>
        </SectionCard>
      </View>
    );
  }
  const summary = DUNGEONS_MESSAGES.questsSummary(shown.length, FACTION_NAME[faction]);
  return (
    <FoldingSection actionLabel={`${copy.heading}, ${summary}`} summary={summary} testID={DUNGEON_TEST_IDS.quests} title={copy.heading}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        <Text style={muted}>{copy.source}</Text>
        <ProvenanceBadge provenance={PROVENANCE.published} />
      </View>
      <Text style={muted}>{copy.notInData}</Text>
      <View>
        {shown.map((quest) => (
          <ForeverQuestRow key={quest.id} quest={quest} />
        ))}
      </View>
      <Text style={muted}>{copy.zoneQuests}</Text>
    </FoldingSection>
  );
}
