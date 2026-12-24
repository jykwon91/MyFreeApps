import type { RaidPageProblem } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import RaidDescriptionCard from "./RaidDescriptionCard";
import RaidFooter from "./RaidFooter";
import RaidGroupsSection from "./RaidGroupsSection";
import RaidHeaderCard from "./RaidHeaderCard";
import RaidSignupsSection from "./RaidSignupsSection";
import RaidStatusLists from "./RaidStatusLists";

interface RaidBodyProps {
  page: RaidPage;
  now: number;
  fetchedAt: number | undefined;
  isFetching: boolean;
  problem: RaidPageProblem | null;
  msLeft: number;
  showGroups: boolean;
  onRefresh: () => void;
}

/** The raid as its Discord post shows it: header, description, the leader's groups while they share them, the line-up, then the lists. */
export default function RaidBody({ page, now, fetchedAt, isFetching, problem, msLeft, showGroups, onRefresh }: RaidBodyProps) {
  const { spacing } = useTheme();
  // A link to the groups scrolls to them once the description above has its final height, or they would move after the scroll.
  const [isDescriptionSettled, setIsDescriptionSettled] = useState(page.description.length === 0);
  return (
    <View style={{ gap: spacing.lg }}>
      <RaidHeaderCard now={now} page={page} />
      <RaidDescriptionCard now={now} onSettled={() => setIsDescriptionSettled(true)} segments={page.description} />
      {page.groups ? <RaidGroupsSection groups={page.groups} iconsVersion={page.icons_version} isTarget={showGroups && isDescriptionSettled} /> : null}
      <RaidSignupsSection page={page} />
      <RaidStatusLists iconsVersion={page.icons_version} lists={page.lists} />
      <RaidFooter fetchedAt={fetchedAt} isFetching={isFetching} msLeft={msLeft} now={now} onRefresh={onRefresh} problem={problem} />
    </View>
  );
}
