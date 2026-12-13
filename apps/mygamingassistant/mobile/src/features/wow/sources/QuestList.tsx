import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import QuestRow from "./QuestRow";

interface QuestListProps {
  quests: readonly ItemQuest[];
  /** The player's side, whose quest givers are named. */
  faction: PlayerFaction;
  /** Set when these are quests only the other faction gets. */
  otherFaction: PlayerFaction | null;
}

export default function QuestList({ quests, faction, otherFaction }: QuestListProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {otherFaction ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.factionOnly(otherFaction)}</Text> : null}
      {quests.map((quest) => (
        <QuestRow key={quest.id} quest={quest} faction={otherFaction ?? faction} />
      ))}
    </View>
  );
}
