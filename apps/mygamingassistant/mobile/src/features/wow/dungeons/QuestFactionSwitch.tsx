import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_FACTION_ANNOUNCE_DELAY_MS, DUNGEON_FACTION_SEGMENTS, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";

interface QuestFactionSwitchProps {
  faction: PlayerFaction;
  onChange: (faction: PlayerFaction) => void;
}

/** "Quests for Alliance | Horde": which side's quests the sections under it show. It changes this view only, never the saved faction. Read aloud after a change, not on opening. */
export default function QuestFactionSwitch({ faction, onChange }: QuestFactionSwitchProps) {
  const { colors, spacing, fontSize } = useTheme();
  const announce = useSettledAnnouncement(DUNGEON_FACTION_ANNOUNCE_DELAY_MS);
  return (
    <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.factionBar}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{DUNGEONS_MESSAGES.questsFor}</Text>
      <SegmentedControl
        accessibilityLabel={DUNGEONS_MESSAGES.questsFor}
        onChange={(next) => {
          if (next === faction) return;
          onChange(next);
          announce(DUNGEONS_MESSAGES.factionAnnounce(DUNGEON_FACTION_SEGMENTS.find((segment) => segment.value === next)?.label ?? next));
        }}
        role="radio"
        segments={DUNGEON_FACTION_SEGMENTS}
        value={faction}
      />
    </View>
  );
}
