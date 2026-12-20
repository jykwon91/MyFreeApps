import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { AH_BASICS, SELL_ITEMS, VENDOR_ITEMS } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";
import SectionCard from "../shared/SectionCard";
import GoldTipList from "./GoldTipList";

/** What to put on the auction house, what to vendor, and how to post. */
export default function GoldSellSection() {
  const { colors, spacing, fontSize } = useTheme();
  const heading = { fontSize: fontSize.md, fontWeight: "600", color: colors.foreground } as const;
  return (
    <SectionCard title={GOLD_COPY.sell.title}>
      <View style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.sell}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.sell.intro}</Text>
        <Text accessibilityRole="header" style={heading}>
          {GOLD_COPY.sell.keep}
        </Text>
        <GoldTipList tips={SELL_ITEMS} />
        <Text accessibilityRole="header" style={heading}>
          {GOLD_COPY.sell.vendor}
        </Text>
        <GoldTipList tips={VENDOR_ITEMS} />
        <Text accessibilityRole="header" style={heading}>
          {GOLD_COPY.sell.basics}
        </Text>
        {AH_BASICS.map((tip) => (
          <Text key={tip} style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {`•  ${tip}`}
          </Text>
        ))}
      </View>
    </SectionCard>
  );
}
