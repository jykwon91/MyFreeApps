import { classAccent } from "@mygamingassistant/api-client/wow/data/classAccents";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { countLabel } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_TEST_IDS } from "../../../constants/wowRaid";
import RaidColumnCard from "./RaidColumnCard";
import RaidDiscordButton from "./RaidDiscordButton";
import RaidRoleChips from "./RaidRoleChips";
import RaidSectionHeading from "./RaidSectionHeading";

/** The line-up: the role row, then a card per column with anyone in it, in the post's order, one under another; else sign-ups happen on the post, so point there. */
export default function RaidSignupsSection({ page }: { page: RaidPage }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={RAID_TEST_IDS.signups}>
      <RaidSectionHeading title={RAID_PAGE_COPY.signupsHeading} />
      <RaidRoleChips iconsVersion={page.icons_version} roles={page.roles} />
      {page.columns.length === 0 ? (
        <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_TEST_IDS.noSignups}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RAID_PAGE_COPY.noSignups}</Text>
          {page.discord_url ? <RaidDiscordButton url={page.discord_url} /> : null}
        </View>
      ) : null}
      {page.columns.map((column) => (
        <RaidColumnCard accent={classAccent(column.key)} count={countLabel(column.count, column.limit)} entries={column.entries} heading={column.label} icon={column.icon} iconsVersion={page.icons_version} key={column.key} />
      ))}
    </View>
  );
}
