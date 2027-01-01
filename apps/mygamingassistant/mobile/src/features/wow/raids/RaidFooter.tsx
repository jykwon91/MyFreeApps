import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { guildWaitText } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import type { RaidPageProblem } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import { updatedLabel } from "@mygamingassistant/api-client/wow/lib/raidTime";
import { LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_MESSAGES, RAID_TEST_IDS } from "../../../constants/wowRaid";
import RaidCredits from "./RaidCredits";

interface RaidFooterProps {
  /** When the raid was last read; undefined before the first read lands. */
  fetchedAt: number | undefined;
  now: number;
  isFetching: boolean;
  /** Why the last re-read failed, while what's shown is from before it. */
  problem: RaidPageProblem | null;
  /** Milliseconds until reads start again; 0 when they aren't held. */
  msLeft: number;
  onRefresh: () => void;
}

/** "Updated 20 seconds ago" and [Refresh]. The screen also re-reads every minute in view. The age isn't a live region: it changes every few seconds and says nothing new. */
export default function RaidFooter({ fetchedAt, now, isFetching, problem, msLeft, onRefresh }: RaidFooterProps) {
  const { colors, spacing, fontSize } = useTheme();
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const failure = problem ? `${RAID_PAGE_COPY.refreshFailed} ${problem.message}` : undefined;
  useAnnouncement(failure, "polite");
  return (
    <View style={{ gap: spacing.md, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.lg }} testID={RAID_TEST_IDS.footer}>
      {fetchedAt === undefined ? null : <Text style={note}>{updatedLabel(fetchedAt, now)}</Text>}
      {msLeft > 0 ? <Text style={note}>{RAID_MESSAGES.held(guildWaitText(msLeft))}</Text> : null}
      {failure ? <Text style={{ fontSize: fontSize.sm, color: colors.destructiveText }}>{failure}</Text> : null}
      <LoadingButton disabled={msLeft > 0} isLoading={isFetching} loadingText={RAID_MESSAGES.refreshing} onPress={onRefresh} variant="secondary">
        {RAID_PAGE_COPY.refresh}
      </LoadingButton>
      <RaidCredits />
    </View>
  );
}
