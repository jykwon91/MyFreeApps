import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbSpotLabel } from "@mygamingassistant/api-client/wow/gold/herbSpotLabel";
import type { HerbOtherZone } from "@mygamingassistant/api-client/wow/types/gold/herbOtherZone";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";
import DirectionsLink from "../shared/DirectionsLink";

/** The herb's next best spots, with their map coordinates. */
export default function GoldHerbOtherSpots({ herb, others }: { herb: string; others: readonly HerbOtherZone[] }) {
  const { colors, spacing, fontSize } = useTheme();
  if (others.length === 0) return null;
  return (
    <View accessibilityLabel={GOLD_COPY.herbs.otherPlaces(herb)} style={{ gap: spacing.xs }} testID={GOLD_TEST_IDS.herbOthers}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.herbs.alsoGrows}</Text>
      {others.map((other) => (
        <View key={other.spot.zoneId} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{herbSpotLabel(other.spot)}</Text>
          <DirectionsLink name={`${herb} in ${other.spot.zoneName}`} spot={other.spot} />
        </View>
      ))}
    </View>
  );
}
