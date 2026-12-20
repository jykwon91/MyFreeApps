import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbGoldVerdictLine, herbSharedZoneLine } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { herbGoldSummary, herbSharedZones } from "@mygamingassistant/api-client/wow/gold/herbGold";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";

/** Over the herb list: which herbs to look for and which to skip, and where one trip picks several. Nothing without prices. */
export default function GoldHerbVerdictSummary({ rows }: { rows: readonly HerbGoldRow[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const line = herbGoldVerdictLine(herbGoldSummary(rows));
  if (line === null) return null;
  const shared = herbSharedZones(rows);
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOLD_TEST_IDS.herbSummary}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{line}</Text>
      {shared.length > 0 ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.herbs.sharedHeading}</Text>
          {shared.map((zone) => (
            <Text key={zone.zoneId} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              {`•  ${herbSharedZoneLine(zone)}`}
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}
