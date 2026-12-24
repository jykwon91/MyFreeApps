import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { GROUP_SIZE } from "@mygamingassistant/api-client/wow/data/raidPlanner";
import { countLabel, groupLabel } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import { unplacedLabel } from "@mygamingassistant/api-client/wow/lib/raidPlanLabels";
import type { RaidGroups } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { useContext, useEffect, useRef, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { RAID_TEST_IDS } from "../../../constants/wowRaid";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import RaidColumnCard from "./RaidColumnCard";
import RaidSectionHeading from "./RaidSectionHeading";

interface RaidGroupsSectionProps {
  groups: RaidGroups;
  iconsVersion: string;
  /** A link to the groups opened this screen: scroll here once they are on it. */
  isTarget: boolean;
}

/** The leader's groups, while they share them: each group's players in seat order, and how many seated players are in none yet. */
export default function RaidGroupsSection({ groups, iconsVersion, isTarget }: RaidGroupsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scrollBack = useContext(ScrollBackContext);
  const section = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (isTarget && section.current) scrollBack(section.current);
  }, [isTarget, scrollBack]);
  return (
    <View ref={section} style={{ gap: spacing.md }} testID={RAID_TEST_IDS.groups}>
      <RaidSectionHeading title={RAID_PAGE_COPY.groupsHeading} />
      {groups.groups.length === 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RAID_PAGE_COPY.noGroups}</Text> : null}
      {groups.groups.map((group) => (
        <RaidColumnCard count={countLabel(group.entries.length, GROUP_SIZE)} entries={group.entries} heading={groupLabel(group.number)} icon={null} iconsVersion={iconsVersion} key={group.number} />
      ))}
      {groups.unplaced > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{unplacedLabel(groups.unplaced)}</Text> : null}
    </View>
  );
}
