import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { spotText } from "@mygamingassistant/api-client/wow/lib/vendors/spotText";
import type { ReputationVendor } from "@mygamingassistant/api-client/wow/types/reputation/reputationVendor";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { REPUTATION_TEST_IDS } from "../../../constants/wowReputation";
import DirectionsLink from "../shared/DirectionsLink";

/** Who sells it and where: name · title, place and coordinates — or the instance they stand in — with their side and stock. */
export default function RewardVendorLine({ vendor }: { vendor: ReputationVendor }) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={REPUTATION_TEST_IDS.vendor}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{vendor.name}</Text>
        {vendor.title ? ` · ${vendor.title}` : ""}
      </Text>
      <Text style={small}>{vendor.spot ? spotText(vendor.spot) : `${vendor.instance} · ${REPUTATION_TEXT.instanceVendor}`}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <Chip label={FACTION_NAME[vendor.faction]} />
        {vendor.stock > 0 ? <Text style={small}>{stockLabel({ stock: vendor.stock, restockMinutes: vendor.restockMinutes })}</Text> : null}
      </View>
      {vendor.spot ? <DirectionsLink name={vendor.name} spot={vendor.spot} /> : null}
    </View>
  );
}
