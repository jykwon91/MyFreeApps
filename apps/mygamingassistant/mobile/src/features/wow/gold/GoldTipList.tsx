import type { GoldTip } from "@mygamingassistant/api-client/wow/data/gold/goldTypes";
import { goldProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/goldProvenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface GoldTipListProps {
  tips: readonly GoldTip[];
  /** Numbered cards for a "do these first" list; plain rows otherwise. */
  isNumbered?: boolean;
}

/** Tips as cards: the title with how sure it is for Forever, then the detail. */
export default function GoldTipList({ tips, isNumbered = false }: GoldTipListProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {tips.map((tip, index) => (
        <View
          key={tip.id}
          style={{ flexDirection: "row", gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={GOLD_TEST_IDS.tip}
        >
          {isNumbered ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ width: spacing.xl, height: spacing.xl, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary }}
            >
              <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primaryForeground }}>{index + 1}</Text>
            </View>
          ) : null}
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text accessibilityLabel={isNumbered ? GOLD_MESSAGES.rankLabel(index + 1, tip.title) : undefined} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {tip.title}
            </Text>
            <ProvenanceBadge provenance={goldProvenance(tip.confidence)} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{tip.detail}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
