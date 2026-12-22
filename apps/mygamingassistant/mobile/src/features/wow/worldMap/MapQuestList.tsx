import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { QuestInfo } from "@mygamingassistant/api-client/wow/types/worldMap";
import { LEVEL_BAND_LABEL, levelBand } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import { LEVEL_BAND_TONE } from "../../../constants/wowMapLevelTones";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

interface MapQuestListProps {
  giverName: string;
  quests: readonly QuestInfo[];
  /** Colours by difficulty, as the quest log does, when set; the colour's meaning is read out too. */
  level: number | null;
}

/** The quests one giver starts, easiest first. */
export default function MapQuestList({ giverName, quests, level }: MapQuestListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <View accessibilityLabel={MAP_MESSAGES.questsFrom(giverName)} style={{ gap: spacing.xs }}>
      {quests.map((quest) => {
        const band = level === null ? null : levelBand(quest.level, level);
        const from = level !== null && quest.minLevel > level ? WORLD_MAP_COPY.questFromLevel(quest.minLevel) : "";
        const forClass = quest.classes.length > 0 ? WORLD_MAP_COPY.classQuest : "";
        return (
          <Text
            key={quest.id}
            accessibilityLabel={`${MAP_MESSAGES.questLine(quest.level, quest.title)}${band ? `, ${LEVEL_BAND_LABEL[band]}` : ""}${from}${forClass}`}
            style={{ fontSize: fontSize.sm, color: band ? tones[LEVEL_BAND_TONE[band]] : colors.foreground }}
          >
            <Text style={{ fontVariant: ["tabular-nums"] }}>[{quest.level}]</Text> {quest.title}
            {from || forClass ? <Text style={{ color: colors.mutedForeground }}>{`${from}${forClass}`}</Text> : null}
          </Text>
        );
      })}
    </View>
  );
}
