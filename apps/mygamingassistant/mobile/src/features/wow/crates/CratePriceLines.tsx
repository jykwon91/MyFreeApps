import { CRATE_NO_PER_REWARD } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesCopy";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CRATES_TEST_IDS } from "../../../constants/wowCrates";
import { crateBreakdownText, crateCheapestText, cratePerRewardText, crateTotalText } from "../../../utils/crateText";
import PriceSlot from "../professionTiers/PriceSlot";

interface CratePriceLinesProps {
  row: CrateRow;
  /** True while the prices load: each line is a loading bar the size of its text. */
  isLoading: boolean;
}

/** What a crate costs: one reward in bold, the total, the cheapest bundle and the sum. */
export default function CratePriceLines({ row, isLoading }: CratePriceLinesProps) {
  const { colors, fontSize } = useTheme();
  const perReward = cratePerRewardText(row);
  const total = crateTotalText(row);
  const cheapest = crateCheapestText(row);
  const breakdown = crateBreakdownText(row);
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <>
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
            <Text style={{ fontSize: fontSize.md, fontStyle: "italic", color: colors.mutedForeground }}>{CRATE_NO_PER_REWARD}</Text>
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
    </>
  );
}
