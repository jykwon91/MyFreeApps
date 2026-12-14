import type { PlainProvenance } from "@mygamingassistant/api-client/wow/types/provenance/plainProvenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface DungeonFactRowProps {
  label: string;
  value: string;
  /** Where the fact comes from; none for a fact we don't know. */
  provenance?: PlainProvenance;
}

/** One labelled fact with its source tag (when known), read as one line: "Recommended level: Level 17–26". */
export default function DungeonFactRow({ label, value, provenance }: DungeonFactRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.fact}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{value}</Text>
        {provenance ? <ProvenanceBadge provenance={provenance} /> : null}
      </View>
    </View>
  );
}
