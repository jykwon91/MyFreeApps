import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { poiSideBadge } from "@mygamingassistant/api-client/wow/lib/worldMap/poiSideBadge";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import type { MapPoi, PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** Where a place's location comes from (Classic, or seen in Forever), and who can use it. */
export default function MapPoiBadges({ poi, faction }: { poi: MapPoi; faction: PlayerFaction }) {
  const { spacing } = useTheme();
  const { side, isOtherFaction } = poiSideBadge(poi, faction);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
      <ProvenanceBadge {...poiProvenance(poi)} />
      {side ? <Chip label={side} tone="accent" /> : null}
      {isOtherFaction ? <Chip label={WORLD_MAP_COPY.otherFaction} tone="danger" /> : null}
    </View>
  );
}
