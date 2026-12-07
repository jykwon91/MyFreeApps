import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { describeGather, gatherOfSpots, hostileGroundLabel, rankObjectSpots } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ContainerDropList from "./ContainerDropList";
import ObjectSpotRow from "./ObjectSpotRow";

interface ContainerListProps {
  sources: Pick<ItemSources, "containers" | "objectSpots" | "containerDrops">;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/**
 * Clams, herbs and crates that hold it, and where: the zones with the most of them on the ground (yours first), or the
 * mobs that drop the clam. A chest with no fixed spot is only named.
 */
export default function ContainerList({ sources, faction, zoneId, level }: ContainerListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { containers, objectSpots, containerDrops } = sources;
  const gather = gatherOfSpots(objectSpots);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{gather ? ITEM_SOURCES_COPY.gatherFrom(describeGather(gather)) : ITEM_SOURCES_COPY.foundIn}</Text> {containers.join(", ")}.
      </Text>
      {rankObjectSpots(objectSpots, faction, zoneId).map((object) => (
        <ObjectSpotRow key={`${object.name}-${object.spot.zoneId}`} named={containers.length > 1} object={object} warning={hostileGroundLabel(object.spot, faction)} />
      ))}
      {containerDrops.map(({ name, drop }) => (
        <View key={name} style={{ gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
            <Text style={{ fontWeight: "600" }}>{name}</Text> <Text style={{ color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.openFromBags}</Text>
          </Text>
          <ContainerDropList drop={drop} faction={faction} level={level} zoneId={zoneId} />
        </View>
      ))}
    </View>
  );
}
