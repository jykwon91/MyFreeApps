import { LIST_STATUS } from "@mygamingassistant/api-client/wow/data/raidPage";
import type { RaidStatusList } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RAID_MESSAGES, RAID_TEST_IDS } from "../../../constants/wowRaid";
import Disclosure from "../shared/Disclosure";
import RaidColumnCard from "./RaidColumnCard";
import RaidSectionHeading from "./RaidSectionHeading";

interface RaidStatusListsProps {
  lists: RaidStatusList[];
  iconsVersion: string;
}

/** Tentative, Bench and Absence, whichever have anyone on them; off the line, so unnumbered. Absence mostly matters to the leader: it folds shut under its count. */
export default function RaidStatusLists({ lists, iconsVersion }: RaidStatusListsProps) {
  const { spacing } = useTheme();
  if (lists.length === 0) return null;
  return (
    <View style={{ gap: spacing.md }} testID={RAID_TEST_IDS.lists}>
      <RaidSectionHeading title={lists.map((list) => list.label).join(" · ")} />
      {lists.map((list) => {
        const card = <RaidColumnCard count={String(list.entries.length)} entries={list.entries} heading={list.label} icon={list.icon} iconsVersion={iconsVersion} />;
        if (list.status !== LIST_STATUS.ABSENCE) return <View key={list.status}>{card}</View>;
        return (
          <Disclosure key={list.status} label={RAID_MESSAGES.listCount(list.label, list.entries.length)}>
            {card}
          </Disclosure>
        );
      })}
    </View>
  );
}
