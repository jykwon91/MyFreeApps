import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { describeClientItem } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import { vendorPriceText, vendorWhy } from "@mygamingassistant/api-client/wow/lib/vendors/vendorPickText";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { VendorPick } from "@mygamingassistant/api-client/wow/types/vendors/vendorPick";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { VENDOR_ITEM_ICON_SIZE, VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** One item on a vendor's card: what it is, why it's worth it, what it costs and what you need. */
export default function VendorPickRow({ pick }: { pick: VendorPick }) {
  const { colors, spacing, fontSize } = useTheme();
  const { item, offer, classicAsk } = pick;
  const standing = offer.standing;
  const why = vendorWhy(pick);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs }} testID={VENDORS_TEST_IDS.pick}>
      <ItemNameWithIcon itemId={item.id} name={item.name} size={VENDOR_ITEM_ICON_SIZE} />
      <Text style={small}>{describeClientItem(item)}</Text>
      <View testID={VENDORS_TEST_IDS.why}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{why.text}</Text>
        {why.over ? <ItemNameWithIcon itemId={why.over.itemId} name={why.over.name} size={VENDOR_ITEM_ICON_SIZE} /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <Text style={small} testID={VENDORS_TEST_IDS.price}>
          {vendorPriceText(pick.price)}
        </Text>
        {standing ? (
          <View testID={VENDORS_TEST_IDS.standing}>
            <Chip label={`${standing.standing} with ${standing.faction}`} />
          </View>
        ) : null}
        {standing ? <ProvenanceBadge provenance={offer.standingFrom === "classic" ? PROVENANCE.classic : PROVENANCE.client} /> : null}
        {offer.stock > 0 ? <Text style={small}>{stockLabel(offer)}</Text> : null}
      </View>
      {classicAsk && !standing ? <Text style={small}>{VENDOR_TEXT.classicAsk(classicAsk.standing, classicAsk.faction)}</Text> : null}
      {offer.quests.map((quest) => (
        <Text key={quest} style={small}>
          {VENDOR_TEXT.quest(quest)}
        </Text>
      ))}
    </View>
  );
}
