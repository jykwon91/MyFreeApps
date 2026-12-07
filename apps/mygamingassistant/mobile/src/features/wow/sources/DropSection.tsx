import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { levelRange, mobsForLevel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { DropSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import MobList from "./MobList";

interface DropSectionProps {
  drop: DropSource;
  faction: PlayerFaction;
  level: number | null;
}

/**
 * Open-world drops: every named mob that drops it, best to farm at your level first, then a random world drop's level
 * range. Gear drops are rare, so unlike the food pages a low chance still lists the mobs.
 */
export default function DropSection({ drop, faction, level }: DropSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const ranked = mobsForLevel(drop.mobs, level);
  return (
    <View style={{ gap: spacing.sm }}>
      {ranked.length > 0 ? <MobList faction={faction} level={level} mobs={ranked} /> : null}
      {drop.more > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.andMoreMobs(drop.more)}</Text> : null}
      {drop.world ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{ITEM_SOURCES_COPY.worldDrop(levelRange(drop.levels), drop.zones)}</Text>
      ) : null}
    </View>
  );
}
