import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import { FACTION, POI_KIND, type MapPoi, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** Where a place's location comes from (Classic, or seen in Forever), and who can use it. */
export default function MapPoiBadges({ poi, faction }: { poi: MapPoi; faction: PlayerFaction }) {
  const { spacing } = useTheme();
  let side: string | null = null;
  if (poi.faction === FACTION.neutral && poi.kind === POI_KIND.service) side = WORLD_MAP_COPY.neutralTown;
  else if (poi.faction === FACTION.neutral && poi.kind === POI_KIND.questGiver) side = WORLD_MAP_COPY.bothFactions;
  const other = poi.faction !== FACTION.neutral && poi.faction !== faction;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
      <ProvenanceBadge {...poiProvenance(poi)} />
      {side ? <Chip label={side} tone="accent" /> : null}
      {other ? <Chip label={WORLD_MAP_COPY.otherFaction} tone="danger" /> : null}
    </View>
  );
}
