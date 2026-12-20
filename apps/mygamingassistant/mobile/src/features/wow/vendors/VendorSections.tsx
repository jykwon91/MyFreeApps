import { VENDOR_SECTION_TITLE } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { vendorCountText, vendorEmptyText } from "@mygamingassistant/api-client/wow/lib/vendors/vendorPickText";
import type { VendorView } from "@mygamingassistant/api-client/wow/types/vendors/vendorView";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { VENDORS_TEST_IDS } from "../../../constants/wowVendors";
import VendorCardView from "./VendorCardView";

/** The count line, then the vendors by how you pay: gold alone, or with a reputation standing. */
export default function VendorSections({ view }: { view: VendorView }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={VENDORS_TEST_IDS.count}>
        {vendorCountText(view)}
      </Text>
      {view.sections.length === 0 ? (
        <View style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={VENDORS_TEST_IDS.empty}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{vendorEmptyText(view)}</Text>
        </View>
      ) : null}
      {view.sections.map((section) => (
        <View key={section.id} style={{ gap: spacing.md }} testID={VENDORS_TEST_IDS.section}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {VENDOR_SECTION_TITLE[section.id]}
          </Text>
          {section.cards.map((card) => (
            <VendorCardView card={card} key={card.key} />
          ))}
        </View>
      ))}
    </View>
  );
}
