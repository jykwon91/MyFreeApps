import { CRATE_TIER_LABEL } from "@mygamingassistant/api-client/wow/data/professions/crates/crateTiers";
import { crateDisplayName } from "@mygamingassistant/api-client/wow/lib/crates/crateDisplayName";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { CRATES_MESSAGES, CRATES_TEST_IDS } from "../../../constants/wowCrates";
import ItemNameLink from "../items/ItemNameLink";
import CrateBundleList from "./CrateBundleList";
import CratePriceLines from "./CratePriceLines";

interface CrateCardProps {
  row: CrateRow;
  /** True while the prices load: the price slots are loading bars, and nothing is said about a total yet. */
  isLoading: boolean;
  /** False once the prices are in (or failed) and none of the crates has a known price: one "No price" says so, in place of lines that would each repeat it. */
  hasPrices: boolean;
}

/**
 * One crate: its name (without "Waylaid Crate:", which the link's label keeps) and tier, what it costs, then every bundle on request.
 * The words are bundled, so the card shows at once.
 */
function CrateCard({ row, isLoading, hasPrices }: CrateCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { crate } = row;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={CRATES_TEST_IDS.card}
    >
      <ItemNameLink fullName={crate.name} itemId={crate.id} name={crateDisplayName(crate.name)} />
      <View style={{ flexDirection: "row" }}>
        <Chip label={CRATE_TIER_LABEL[crate.tier]} />
      </View>
      {isLoading || hasPrices ? (
        <CratePriceLines isLoading={isLoading} row={row} />
      ) : (
        <Text style={{ fontSize: fontSize.md, fontStyle: "italic", color: colors.mutedForeground }}>{CRATES_MESSAGES.noPrice}</Text>
      )}
      <CrateBundleList bundles={row.bundles} isLoading={isLoading} />
    </View>
  );
}

export default memo(CrateCard);
