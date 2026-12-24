import { formatRaidClock, formatRaidDay, fromNow } from "@mygamingassistant/api-client/wow/lib/raidTime";
import { RAID_ICON, RAID_STATE } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import RaidIcon from "./RaidIcon";

interface RaidTimeLinesProps {
  page: Pick<RaidPage, "starts_at" | "closes_at" | "state" | "icons_version">;
  now: number;
}

/** When the raid starts, in the phone's zone and how soon, and when sign-ups close while they're open. */
export default function RaidTimeLines({ page, now }: RaidTimeLinesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isCancelled = page.state === RAID_STATE.CANCELLED;
  const row = { flexDirection: "row", alignItems: "center", gap: spacing.sm } as const;
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={row}>
        <RaidIcon name={RAID_ICON.DATE} version={page.icons_version} />
        <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>
          <Text style={{ fontWeight: "600", textDecorationLine: isCancelled ? "line-through" : "none" }}>
            {formatRaidDay(page.starts_at)} · {formatRaidClock(page.starts_at)}
          </Text>
          <Text style={{ color: colors.mutedForeground }}> ({fromNow(page.starts_at, now)})</Text>
        </Text>
      </View>
      {page.closes_at ? (
        <View style={row}>
          <RaidIcon name={RAID_ICON.LOCK} version={page.icons_version} />
          <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{RAID_PAGE_COPY.signupsClose} {fromNow(page.closes_at, now)}</Text>
        </View>
      ) : null}
    </View>
  );
}
