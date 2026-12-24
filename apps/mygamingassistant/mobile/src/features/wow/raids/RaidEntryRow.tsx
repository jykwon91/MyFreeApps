import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { RAID_ICON } from "@mygamingassistant/api-client/wow/data/raidPage";
import { classAccent } from "@mygamingassistant/api-client/wow/data/classAccents";
import type { RaidEntry } from "@mygamingassistant/api-client/wow/types/raid";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_COLUMN_ACCENT_WIDTH, RAID_ORDER_MIN_WIDTH, RAID_TEST_IDS } from "../../../constants/wowRaid";
import { raidEntryLabel } from "../../../utils/raidEntryLabel";
import RaidIcon from "./RaidIcon";

interface RaidEntryRowProps {
  entry: RaidEntry;
  iconsVersion: string;
}

/** A player as the post shows them: order number, spec (else class) icon, name, then "late" and "queued" in words. One thing to a screen reader. A long name wraps rather than being cut. */
export default function RaidEntryRow({ entry, iconsVersion }: RaidEntryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      accessibilityLabel={raidEntryLabel(entry)}
      accessible
      style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs, paddingRight: spacing.md }}
      testID={RAID_TEST_IDS.row}
    >
      <View style={{ alignSelf: "stretch", width: RAID_COLUMN_ACCENT_WIDTH, backgroundColor: classAccent(entry.wow_class) }} />
      {entry.number !== null ? <Text style={[small, { minWidth: RAID_ORDER_MIN_WIDTH, textAlign: "right" }]}>{entry.number}</Text> : null}
      {entry.icon ? <RaidIcon name={entry.icon} version={iconsVersion} /> : null}
      <Text style={{ flex: 1, fontSize: fontSize.md, color: entry.queued ? colors.mutedForeground : colors.foreground, textDecorationLine: entry.queued ? "line-through" : "none" }}>{entry.name}</Text>
      {entry.late ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <RaidIcon name={RAID_ICON.LATE} version={iconsVersion} />
          <Text style={small}>{RAID_PAGE_COPY.lateWord}</Text>
        </View>
      ) : null}
      {entry.queued ? <Text style={small}>{RAID_PAGE_COPY.queuedWord}</Text> : null}
    </View>
  );
}
