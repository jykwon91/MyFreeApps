import { levelRange, placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { SkinningZone } from "@mygamingassistant/api-client/wow/types/gathering/skinningZone";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_SMALL_ICON_SIZE, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import DirectionsLink from "../shared/DirectionsLink";
import GatheringItemName from "./GatheringItemName";

/** One zone to skin in: its beasts in your band, each with what it skins into, where its pack is and Directions there. */
export default function SkinningZoneRow({ zone }: { zone: SkinningZone }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md }} testID={GATHERING_TEST_IDS.zone}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>
        {zone.zoneName} <Text style={{ fontSize: fontSize.sm, fontWeight: "400", color: colors.mutedForeground }}>· {GATHERING_MESSAGES.skinZoneBeasts(zone.spawns)}</Text>
      </Text>
      {zone.mobs.map((mob) => (
        <View key={mob.name} style={{ gap: spacing.xs }}>
          <View accessible style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
              <Text style={{ fontWeight: "600" }}>{mob.name}</Text> <Text style={muted}>{levelRange([mob.minLevel, mob.maxLevel])}</Text>
            </Text>
            <GatheringItemName itemId={mob.leather.id} name={mob.leather.name} size={GATHERING_SMALL_ICON_SIZE} />
            <Text style={muted}>{GATHERING_MESSAGES.skinMobLine(mob.spawns, placeLabel(mob.spot))}</Text>
          </View>
          <DirectionsLink name={mob.name} spot={mob.spot} />
        </View>
      ))}
    </View>
  );
}
