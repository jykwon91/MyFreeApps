import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { useDungeonInstanceSlugs } from "@mygamingassistant/api-client/wow/hooks/useDungeonInstanceSlugs";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SOURCE_ROWS_SHOWN } from "../../../constants/wowItems";
import CappedList from "../shared/CappedList";
import InstanceDropRow from "./InstanceDropRow";

interface InstanceDropListProps {
  drops: readonly InstanceDrop[];
  /** More mobs drop it than are listed (only told with the last list). */
  more: number;
  note: string;
}

/** The dungeon or raid mobs that drop it, five first. */
export default function InstanceDropList({ drops, more, note }: InstanceDropListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const slugs = useDungeonInstanceSlugs();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm }}>
      {note ? <Text style={muted}>{note}</Text> : null}
      <CappedList items={drops} keyOf={(drop) => `${drop.instance.id}-${drop.name}`} noun="drops" preview={SOURCE_ROWS_SHOWN} renderItem={(drop) => <InstanceDropRow drop={drop} slugs={slugs} />} />
      {more > 0 ? <Text style={muted}>{ITEM_SOURCES_COPY.andMoreMobsInside(more)}</Text> : null}
    </View>
  );
}
