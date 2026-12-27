import { bisBadgeText } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionBisCopy";
import type { BisPick } from "@mygamingassistant/api-client/wow/types/auctionHouse/bisPick";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";

/** A small tag on a row that is one of the top picks for its slot ("#1 Head"), and what it needs ("Needs Engineering 225") when it needs a profession. Reads aloud with the row, so it is not a group of its own. */
export default function AuctionBisBadge({ pick }: { pick: BisPick }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }} testID={AUCTION_TEST_IDS.bisBadge}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primary, borderWidth: 1, borderColor: colors.primary, borderRadius: 999, paddingHorizontal: spacing.sm }}>
        {bisBadgeText(pick)}
      </Text>
      {pick.needs ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, borderWidth: 1, borderColor: colors.border, borderRadius: 4, paddingHorizontal: spacing.xs }}>{pick.needs}</Text>
      ) : null}
    </View>
  );
}
