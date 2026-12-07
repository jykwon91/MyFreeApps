import { CRATE_TIER_LABEL } from "@mygamingassistant/api-client/wow/data/professions/crates/crateTiers";
import { crateDisplayName } from "@mygamingassistant/api-client/wow/lib/crates/crateDisplayName";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { CRATES_MESSAGES, CRATES_TEST_IDS } from "../../../constants/wowCrates";
import { crateBreakdownText, crateCheapestText, cratePerRewardText, crateTotalText } from "../../../utils/crateText";
import ItemNameLink from "../items/ItemNameLink";
import PriceSlot from "../professionTiers/PriceSlot";
import CrateBundleList from "./CrateBundleList";

interface CrateCardProps {
  row: CrateRow;
  /** True while the prices load: the price slots are loading bars, and nothing is said about a total yet. */
  isLoading: boolean;
}

/**
 * One crate: its name (without "Waylaid Crate:", which the link's label keeps) and tier, what one reward costs in bold, the total for
 * all its rewards, the cheapest bundle and the sum, then every bundle on request. The words are bundled, so the card shows at once.
 */
function CrateCard({ row, isLoading }: CrateCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { crate } = row;
  const perReward = cratePerRewardText(row);
  const total = crateTotalText(row);
  const cheapest = crateCheapestText(row);
  const breakdown = crateBreakdownText(row);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={CRATES_TEST_IDS.card}
    >
      <ItemNameLink fullName={crate.name} itemId={crate.id} name={crateDisplayName(crate.name)} />
      <View style={{ flexDirection: "row" }}>
        <Chip label={CRATE_TIER_LABEL[crate.tier]} />
      </View>
      <View>
        <PriceSlot fontSize={fontSize.xl} isLoading={isLoading} width="45%">
          {perReward ? (
            <Text
              accessibilityLabel={perReward.spoken}
              style={{ fontSize: fontSize.xl, fontWeight: "700", color: colors.foreground }}
              testID={CRATES_TEST_IDS.perReward}
            >
              {perReward.text}
            </Text>
          ) : (
            <Text style={{ fontSize: fontSize.md, fontStyle: "italic", color: colors.mutedForeground }}>{CRATES_MESSAGES.noPerReward}</Text>
          )}
        </PriceSlot>
        <PriceSlot fontSize={fontSize.sm} isLoading={isLoading} width="55%">
          <Text accessibilityLabel={total.spoken} style={{ ...muted, fontStyle: row.total === null ? "italic" : "normal" }}>
            {total.text}
          </Text>
        </PriceSlot>
      </View>
      <View>
        <PriceSlot fontSize={fontSize.sm} isLoading={isLoading} width="75%">
          <Text accessibilityLabel={cheapest.spoken} style={muted}>
            {cheapest.text}
          </Text>
        </PriceSlot>
        <PriceSlot fontSize={fontSize.sm} isLoading={isLoading} width="85%">
          <Text accessibilityLabel={breakdown.spoken} style={muted}>
            {breakdown.text}
          </Text>
        </PriceSlot>
      </View>
      <CrateBundleList bundles={row.bundles} isLoading={isLoading} />
    </View>
  );
}

export default memo(CrateCard);
