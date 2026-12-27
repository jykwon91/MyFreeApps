import { distanceText, vendorFactionLabel } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import DirectionsLink from "../shared/DirectionsLink";

interface VendorHeadingBlockProps {
  vendor: VendorSpot;
  yards: number | null;
}

/** Who and where: name · title, place and coordinates, faction and distance, and Directions on the World Map. */
export default function VendorHeadingBlock({ vendor, yards }: VendorHeadingBlockProps) {
  const { colors, spacing, fontSize } = useTheme();
  const distance = distanceText(yards);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{vendor.name}</Text>
        {vendor.title ? <Text style={{ color: colors.mutedForeground }}>{` · ${vendor.title}`}</Text> : null}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${placeLabel(vendor)} · ${vendor.x.toFixed(1)}, ${vendor.y.toFixed(1)}`}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Chip label={vendorFactionLabel(vendor.faction)} />
        {distance ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{distance}</Text> : null}
      </View>
      <DirectionsLink name={vendor.name} spot={vendor} />
    </View>
  );
}
