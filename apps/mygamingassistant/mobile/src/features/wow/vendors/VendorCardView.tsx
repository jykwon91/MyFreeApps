import { VENDOR_NAMES_SHOWN } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import type { VendorCard } from "@mygamingassistant/api-client/wow/types/vendors/vendorCard";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { VENDORS_MESSAGES, VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import VendorPickRow from "./VendorPickRow";
import VendorPlaceLine from "./VendorPlaceLine";

/** The vendors that sell the same things (the first few, the rest behind a button), then those things. */
export default function VendorCardView({ card }: { card: VendorCard }) {
  const { colors, spacing, radius } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const vendors = isOpen ? card.vendors : card.vendors.slice(0, VENDOR_NAMES_SHOWN);
  const more = card.vendors.length - VENDOR_NAMES_SHOWN;
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={VENDORS_TEST_IDS.card}
    >
      <View style={{ gap: spacing.sm }}>
        {vendors.map((vendor) => (
          <VendorPlaceLine key={vendor.npcId} vendor={vendor} />
        ))}
      </View>
      {more > 0 ? (
        <LoadingButton onPress={() => setIsOpen(!isOpen)} variant="secondary">
          {isOpen ? VENDORS_MESSAGES.showFewer : VENDORS_MESSAGES.showMore(more)}
        </LoadingButton>
      ) : null}
      <View style={{ gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
        {card.picks.map((pick) => (
          <VendorPickRow key={`${pick.item.id}-${pick.offer.npcId}`} pick={pick} />
        ))}
      </View>
    </View>
  );
}
