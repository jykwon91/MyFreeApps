import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbGoldVerdictGroups } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { herbGoldSummary, herbSharedZones } from "@mygamingassistant/api-client/wow/gold/herbGold";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";
import GoldHerbNameList from "./GoldHerbNameList";

/** Over the herb list: which herbs to look for and which to skip, and where one trip picks several, each herb with its icon. Nothing without prices. */
export default function GoldHerbVerdictSummary({ rows }: { rows: readonly HerbGoldRow[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const itemIds = useMemo(() => new Map(rows.map((row) => [row.name, row.itemId])), [rows]);
  const groups = herbGoldVerdictGroups(herbGoldSummary(rows));
  if (groups.length === 0) return null;
  const shared = herbSharedZones(rows);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOLD_TEST_IDS.herbSummary}>
      {groups.map((group) => (
        <GoldHerbNameList group={group} isLeadStrong itemIds={itemIds} key={group.lead} />
      ))}
      {shared.length > 0 ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.herbs.sharedHeading}</Text>
          {shared.map((zone) => (
            <View key={zone.zoneId} style={{ flexDirection: "row", gap: spacing.xs }}>
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>•</Text>
              <View style={{ flex: 1 }}>
                <GoldHerbNameList group={{ lead: `${zone.zoneName}: `, herbs: zone.herbs, tail: "" }} isLeadStrong={false} itemIds={itemIds} />
              </View>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
