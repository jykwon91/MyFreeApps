import { HISTORY_RANGE_MS, OUTAGE_LIST_LIMIT, OUTAGE_LIST_RANGE } from "@mygamingassistant/api-client/wow/data/serverStatus/historyRanges";
import { OUTAGE_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { listOutages } from "@mygamingassistant/api-client/wow/lib/serverStatus/outages";
import type { RulesetHistory } from "@mygamingassistant/api-client/wow/types/serverStatus/rulesetHistory";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import OutageRow from "./OutageRow";

interface OutageListProps {
  rulesets: readonly RulesetHistory[];
  now: number;
  maxGapMs: number;
}

/** The last 7 days' outages, newest first; the first ten until asked for the rest. */
export default function OutageList({ rulesets, now, maxGapMs }: OutageListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isShowingAll, setIsShowingAll] = useState(false);
  const outages = listOutages(rulesets, now - HISTORY_RANGE_MS[OUTAGE_LIST_RANGE], now, maxGapMs);
  const shown = isShowingAll ? outages : outages.slice(0, OUTAGE_LIST_LIMIT);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {OUTAGE_COPY.heading}
      </Text>
      {outages.length === 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{OUTAGE_COPY.none}</Text> : null}
      <View>
        {shown.map((outage) => (
          <OutageRow key={`${outage.slug}-${outage.start}`} now={now} outage={outage} />
        ))}
      </View>
      {outages.length > OUTAGE_LIST_LIMIT ? (
        <LoadingButton onPress={() => setIsShowingAll((value) => !value)} variant="secondary">
          {isShowingAll ? OUTAGE_COPY.showFewer : OUTAGE_COPY.showAll(outages.length)}
        </LoadingButton>
      ) : null}
    </View>
  );
}
