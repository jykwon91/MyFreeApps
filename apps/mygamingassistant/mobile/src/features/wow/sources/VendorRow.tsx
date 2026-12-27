import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import DirectionsLink from "../shared/DirectionsLink";
import SourceRowFrame from "./SourceRowFrame";
import SpotLine from "./SpotLine";

/** "Kendor Kabonka · Master of Cooking Recipes", where he is, and a note when his stock is limited. */
export default function VendorRow({ vendor }: { vendor: VendorSpot }) {
  const { colors, fontSize } = useTheme();
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{vendor.name}</Text>
        {vendor.title ? <Text style={{ color: colors.mutedForeground }}> · {vendor.title}</Text> : null}
      </Text>
      <SpotLine spot={vendor} />
      <DirectionsLink name={vendor.name} spot={vendor} />
      {vendor.limited ? (
        <View style={{ alignSelf: "flex-start" }}>
          <Chip label={ITEM_SOURCES_COPY.limited(stockLabel(vendor))} />
        </View>
      ) : null}
    </SourceRowFrame>
  );
}
