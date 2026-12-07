import {
  canFarm,
  describeCommonDrop,
  describeRareDrop,
  farmSpots,
  hostileGroundLabel,
  isCommonDrop,
  isFarmMob,
  isRareDrop,
  mobsForLevel,
  type RankedMob,
} from "@mygamingassistant/api-client/wow/food/recipeSources";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { dropMobsHeading } from "@mygamingassistant/api-client/wow/lib/itemPages/dropListText";
import type { DropSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SOURCE_ROWS_SHOWN } from "../../../constants/wowItems";
import CappedList from "../shared/CappedList";
import MobList from "./MobList";
import MobRow from "./MobRow";

interface ContainerDropListProps {
  drop: DropSource;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/**
 * What a container drops, as the food pages tell it: cloth (hundreds of mobs) lists a farm spot per zone, nearest to home
 * first; anything else lists the mobs that drop it, best to farm first; a rare or world drop says only the levels and where.
 */
export default function ContainerDropList({ drop, faction, zoneId, level }: ContainerDropListProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (isRareDrop(drop)) return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{describeRareDrop(drop)}.</Text>;
  if (isCommonDrop(drop)) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{describeCommonDrop(drop)}</Text>
        <CappedList
          items={farmSpots(drop, faction, zoneId, level)}
          keyOf={(mob) => mob.name}
          noun="mobs"
          preview={SOURCE_ROWS_SHOWN}
          renderItem={(mob) => (
            <MobRow
              mob={mob}
              note={level !== null && !canFarm(mob, level) ? ITEM_SOURCES_COPY.tooHighFor(level) : ""}
              warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""}
            />
          )}
        />
      </View>
    );
  }
  const ranked: RankedMob[] = mobsForLevel(drop.mobs, level);
  const farmable = ranked.filter((each) => !each.tooHigh && isFarmMob(each.mob)).length;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{dropMobsHeading(ranked.length, farmable, level)}</Text>
      <MobList faction={faction} level={level} mobs={ranked} />
      {drop.zones.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.mostlyIn(drop.zones)}</Text> : null}
    </View>
  );
}
