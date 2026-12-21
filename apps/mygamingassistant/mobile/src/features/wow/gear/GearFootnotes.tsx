import dataRefresh from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { gearLevelingNote } from "@mygamingassistant/api-client/wow/lib/gear/gearItemText";
import { dataFreshness, dataFreshnessLines } from "@mygamingassistant/api-client/wow/lib/whatsNew/dataFreshness";
import type { DataRefreshRecord } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefreshRecord";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import { useItemCheck } from "../../../hooks/useItemCheck";

const COMMITTED_REFRESH: DataRefreshRecord = dataRefresh;

interface GearFootnotesProps {
  leveling: boolean;
  /** Leveling: items left out because nothing says what level you get them at. */
  unknownLevelCount: number;
  clientBuild: string;
  /** False when the scores aren't the leveling weights (a playstyle's own). */
  levelingWeights: boolean;
}

/** Where the data comes from and the close-score rule. */
export default function GearFootnotes({ leveling, unknownLevelCount, clientBuild, levelingWeights }: GearFootnotesProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const itemCheck = useItemCheck();
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={BUILDS_TEST_IDS.footnotes}>
      <Text style={note}>{GEAR_COPY.sourceKeyLead(clientBuild)}</Text>
      {dataFreshnessLines(dataFreshness(COMMITTED_REFRESH, itemCheck)).map((line) => (
        <Text key={line.id} style={note}>
          {line.text}
        </Text>
      ))}
      <Text style={note}>{GEAR_COPY.closeRule}</Text>
      {leveling ? <Text style={note}>{gearLevelingNote(levelingWeights, unknownLevelCount)}</Text> : null}
    </View>
  );
}
