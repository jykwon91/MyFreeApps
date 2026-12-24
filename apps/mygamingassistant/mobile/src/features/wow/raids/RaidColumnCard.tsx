import type { RaidEntry } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_COLUMN_ACCENT_WIDTH, RAID_TEST_IDS } from "../../../constants/wowRaid";
import RaidEntryRow from "./RaidEntryRow";
import RaidIcon from "./RaidIcon";

interface RaidColumnCardProps {
  heading: string;
  icon: string | null;
  /** "3", or "2/2" against a limit. */
  count: string;
  entries: RaidEntry[];
  iconsVersion: string;
  /** The class colour, as a 3 pt bar; none for Tanks, the lists and "No class yet". */
  accent?: string;
}

/** A column of the line-up, one group, or one of the lists: its heading and count, then its players. */
export default function RaidColumnCard({ heading, icon, count, entries, iconsVersion, accent }: RaidColumnCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_TEST_IDS.card}>
      <View style={{ height: RAID_COLUMN_ACCENT_WIDTH, backgroundColor: accent ?? colors.muted }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border }}>
        {icon ? <RaidIcon name={icon} version={iconsVersion} /> : null}
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {heading}
        </Text>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{count}</Text>
      </View>
      <View style={{ paddingLeft: spacing.sm }}>
        {entries.map((entry) => (
          <RaidEntryRow entry={entry} iconsVersion={iconsVersion} key={entry.id} />
        ))}
      </View>
    </View>
  );
}
