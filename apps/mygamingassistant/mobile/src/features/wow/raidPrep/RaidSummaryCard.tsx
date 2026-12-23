import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { nextStage } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import TextLink from "../shared/TextLink";

interface RaidSummaryCardProps {
  raidName: string;
  stages: readonly RaidPrepStage[];
  /** False while a count the next stage depends on is still loading: naming one now could name the wrong one. */
  isSettled: boolean;
  /** Opens the stage to do next. */
  onGoToNext: (id: string) => void;
}

/** The raid and the next thing to do. Plain text: it changes as the player ticks, and the change is read out separately. The stages below are the way around the screen. */
export default function RaidSummaryCard({ raidName, stages, isSettled, onGoToNext }: RaidSummaryCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const next = isSettled ? nextStage(stages) : null;
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.summary}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{isSettled ? RAID_PREP_COPY.summaryLine(raidName, next) : RAID_PREP_MESSAGES.loadingSummary(raidName)}</Text>
      {next ? (
        <TextLink
          accessibilityLabel={RAID_PREP_MESSAGES.goToNextLabel(stages.indexOf(next) + 1, next.title)}
          isAction
          label={RAID_PREP_MESSAGES.goToNext}
          onPress={() => onGoToNext(next.id)}
        />
      ) : null}
    </View>
  );
}
