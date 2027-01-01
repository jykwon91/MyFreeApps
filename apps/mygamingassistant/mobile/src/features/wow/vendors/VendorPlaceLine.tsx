import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { spotText } from "@mygamingassistant/api-client/wow/lib/vendors/spotText";
import type { GearVendor } from "@mygamingassistant/api-client/wow/types/vendors/gearVendor";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import DirectionsLink from "../shared/DirectionsLink";

/** A vendor: name, title and side, then each place they stand (with its map coordinates). */
export default function VendorPlaceLine({ vendor }: { vendor: GearVendor }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={VENDORS_TEST_IDS.vendor}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{vendor.name}</Text>
        {vendor.title ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{vendor.title}</Text> : null}
        <Chip label={FACTION_NAME[vendor.faction]} />
      </View>
      {vendor.places.map((place) =>
        place.kind === "instance" ? (
          <Text key={place.name} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {VENDOR_TEXT.instance(place.name)}
          </Text>
        ) : (
          <View key={`${place.zoneId}-${place.x}-${place.y}`} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{spotText(place)}</Text>
            <DirectionsLink name={vendor.name} spot={place} />
          </View>
        ),
      )}
    </View>
  );
}
