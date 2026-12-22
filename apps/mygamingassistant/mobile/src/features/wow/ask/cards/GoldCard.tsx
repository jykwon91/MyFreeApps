import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskGoldCard } from "@mygamingassistant/api-client/wow/types/ask/askGoldCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";
import AskSpotsPicker from "./AskSpotsPicker";

/** Making gold at a level: the page's top tips, then the best farm spots on a small map. */
export default function GoldCard({ card }: { card: AskGoldCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const subheading = { fontSize: fontSize.sm, fontWeight: "600" as const, color: colors.mutedForeground };
  return (
    <AskCard heading={ASK_COPY.goldHeading(card.level)}>
      <Text accessibilityRole="header" style={subheading}>
        {ASK_COPY.goldTipsHeading}
      </Text>
      <View style={{ gap: spacing.sm }}>
        {card.tips.map((tip, i) => (
          <View key={tip.title} style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{`${i + 1}. ${tip.title}`}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{tip.detail}</Text>
          </View>
        ))}
      </View>
      <Text accessibilityRole="header" style={subheading}>
        {ASK_COPY.goldSpotsHeading}
      </Text>
      <AskSpotsPicker origin={null} rows={card.rows} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ASK_COPY.vendorNote}</Text>
      <AskCardLink href={card.pageHref} label={ASK_COPY.openGold} />
    </AskCard>
  );
}
