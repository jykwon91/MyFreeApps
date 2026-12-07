import { WRIT_UNKNOWN_ITEM } from "@mygamingassistant/api-client/wow/data/professions/writs/writsCopy";
import { WRIT_TIER_LABEL } from "@mygamingassistant/api-client/wow/data/professions/writs/writTiers";
import type { WritRow } from "@mygamingassistant/api-client/wow/types/writs/writRow";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { WRITS_MESSAGES, WRITS_TEST_IDS } from "../../../constants/wowWrits";
import { writBreakdownText, writTotalText } from "../../../utils/writPriceText";
import ItemNameLink from "../items/ItemNameLink";
import PriceSlot from "../professionTiers/PriceSlot";
import WritDealPill from "./WritDealPill";
import WritTurnIn from "./WritTurnIn";

interface WritCardProps {
  row: WritRow;
  /** True while the prices load: the price slots are loading bars, and nothing is said about a total yet. */
  isLoading: boolean;
}

/**
 * One writ: its name and tier (and "Deal" when it is one), the item it asks for, the total in bold with the sum under it, and
 * where it is handed in when a spot is known. The words are bundled, so the card shows at once; only the prices wait.
 */
function WritCard({ row, isLoading }: WritCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { writ } = row;
  const total = writTotalText(row);
  const breakdown = writBreakdownText(row);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <View
        style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        testID={WRITS_TEST_IDS.card}
      >
        <ItemNameLink itemId={writ.id} name={writ.name} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <View testID={WRITS_TEST_IDS.tier}>
            <Chip label={WRIT_TIER_LABEL[writ.tier]} />
          </View>
          {row.deal ? <WritDealPill tier={writ.tier} /> : null}
        </View>
        {writ.product ? (
          <View>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{WRITS_MESSAGES.askFor}</Text>
            <ItemNameLink itemId={writ.product.id} name={writ.product.name} />
          </View>
        ) : (
          <View testID={WRITS_TEST_IDS.unknownItem}>
            <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
              <Text style={{ fontStyle: "italic" }}>{WRIT_UNKNOWN_ITEM}</Text> · {writ.productName}
            </Text>
          </View>
        )}
        <View>
          <PriceSlot fontSize={fontSize.xl} isLoading={isLoading} width="35%">
            <Text
              accessibilityLabel={row.total === null ? total.spoken : `Total ${total.spoken}`}
              style={{ fontSize: fontSize.xl, fontWeight: "700", color: row.total === null ? colors.mutedForeground : colors.foreground, fontStyle: row.total === null ? "italic" : "normal" }}
              testID={WRITS_TEST_IDS.total}
            >
              {total.text}
            </Text>
          </PriceSlot>
          <PriceSlot fontSize={fontSize.sm} isLoading={isLoading} width="70%">
            <Text accessibilityLabel={breakdown.spoken} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={WRITS_TEST_IDS.breakdown}>
              {breakdown.text}
            </Text>
          </PriceSlot>
        </View>
        {row.turnIn ? <WritTurnIn turnIn={row.turnIn} /> : null}
      </View>
    </View>
  );
}

export default memo(WritCard);
