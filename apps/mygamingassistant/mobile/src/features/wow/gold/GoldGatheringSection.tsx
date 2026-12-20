import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GATHERING_TIPS } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_ICON_SIZE, GOLD_TEST_IDS } from "../../../constants/wowGold";
import GameIcon from "../shared/GameIcon";
import SectionCard from "../shared/SectionCard";

/** The three gathering professions: the steadiest gold while leveling. */
export default function GoldGatheringSection() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFile();
  return (
    <SectionCard title={GOLD_COPY.gathering.title}>
      <View style={{ gap: spacing.sm }} testID={GOLD_TEST_IDS.gathering}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.gathering.intro}</Text>
        {GATHERING_TIPS.map((g) => (
          <View
            key={g.profession}
            style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
            testID={GOLD_TEST_IDS.gatheringCard}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <GameIcon icon={icons.status === "ready" ? professionIcon(g.id, icons.data) : null} size={GOLD_ICON_SIZE} />
              <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
                {g.profession}
              </Text>
            </View>
            <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{g.what}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.gathering.pairsWith(g.pairsWith)}</Text>
          </View>
        ))}
      </View>
    </SectionCard>
  );
}
