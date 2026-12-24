import { RAID_ICON, RAID_STATE_LABEL } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { raidSubtitle, seatsLabel } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_STATE_TONES, RAID_TEST_IDS } from "../../../constants/wowRaid";
import { raidBannerUri } from "../../../utils/raidUris";
import RaidBanner from "./RaidBanner";
import RaidDiscordButton from "./RaidDiscordButton";
import RaidIcon from "./RaidIcon";
import RaidTimeLines from "./RaidTimeLines";

interface RaidHeaderCardProps {
  page: RaidPage;
  now: number;
}

/**
 * The raid's banner, title, time, state and sign-up count, and the way to Discord. The left bar is the post's colour, like the embed's.
 * The state is told in words (the chip's colour only repeats it).
 */
export default function RaidHeaderCard({ page, now }: RaidHeaderCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const banner = raidBannerUri(page.banner_url);
  const subtitle = raidSubtitle(page);
  return (
    <View style={{ overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_TEST_IDS.header}>
      {banner ? <RaidBanner uri={banner} /> : null}
      <View style={{ gap: spacing.md, padding: spacing.lg, borderLeftWidth: spacing.xs, borderLeftColor: page.color }}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
            {page.title}
          </Text>
          {subtitle ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{subtitle}</Text> : null}
        </View>
        <RaidTimeLines now={now} page={page} />
        <View style={{ gap: spacing.sm }}>
          <Chip label={RAID_STATE_LABEL[page.state]} tone={RAID_STATE_TONES[page.state]} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <RaidIcon name={RAID_ICON.SIGNUPS} version={page.icons_version} />
            <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{seatsLabel(page)}</Text>
          </View>
        </View>
        {page.cancel_reason ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            <Text style={{ fontWeight: "600" }}>{RAID_PAGE_COPY.cancelledPrefix}</Text> {page.cancel_reason}
          </Text>
        ) : null}
        {page.discord_url ? <RaidDiscordButton url={page.discord_url} /> : null}
      </View>
    </View>
  );
}
