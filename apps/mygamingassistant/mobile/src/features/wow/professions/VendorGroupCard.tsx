import { offerSummary } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { VendorGroup } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorGroup";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import Disclosure from "../shared/Disclosure";
import VendorHeadingBlock from "./VendorHeadingBlock";
import VendorOfferLine from "./VendorOfferLine";

/** One vendor and the guide's recipes they sell: one trip buys them all. The list opens on tap, and starts open when it holds route recipes. */
export default function VendorGroupCard({ group }: { group: VendorGroup }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={PROFESSIONS_TEST_IDS.vendorGroup}>
      <VendorHeadingBlock vendor={group.vendor} yards={group.yards} />
      <Disclosure defaultOpen={group.onRoute > 0} label={offerSummary(group)}>
        <View style={{ gap: spacing.sm }}>
          {group.offers.map((offer) => (
            <VendorOfferLine key={offer.recipe.itemId} offer={offer} />
          ))}
        </View>
      </Disclosure>
    </View>
  );
}
