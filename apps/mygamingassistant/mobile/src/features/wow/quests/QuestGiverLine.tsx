import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { QuestGiver } from "@mygamingassistant/api-client/wow/types/dungeons/questGiver";
import { QUEST_TARGET_KIND } from "@mygamingassistant/api-client/wow/types/dungeons/questTargetKind";
import { formatMapCoords } from "@mygamingassistant/api-client/wow/worldMap/routeDistance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUEST_REWARD_ICON_SIZE, QUESTS_MESSAGES } from "../../../constants/wowQuests";
import GameIcon from "../shared/GameIcon";
import InsideDungeonChip from "./InsideDungeonChip";

interface QuestGiverLineProps {
  giver: QuestGiver;
  icons: WowIconFile | null;
}

/** One quest giver: its name, and where it stands: zone, sub-zone and coordinates, or "Inside the dungeon". Map links wait for the World Map. */
export default function QuestGiverLine({ giver, icons }: QuestGiverLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { place } = giver;
  const where = place ? `${[place.zoneName, place.subzone].filter(Boolean).join(" · ")} · ${formatMapCoords(place.x, place.y)}` : null;
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {giver.kind === QUEST_TARGET_KIND.item ? <GameIcon icon={icons ? itemIcon(giver.id, icons) : null} kind="item" size={QUEST_REWARD_ICON_SIZE} /> : null}
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{giver.name}</Text>
      </View>
      {giver.kind === QUEST_TARGET_KIND.item ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{QUESTS_MESSAGES.itemStartsQuest}</Text> : null}
      {giver.insideDungeon ? <InsideDungeonChip /> : null}
      {where ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{where}</Text> : null}
    </View>
  );
}
