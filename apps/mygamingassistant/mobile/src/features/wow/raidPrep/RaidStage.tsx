import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { useTheme } from "@platform/mobile";
import type { ComponentRef, ReactNode, Ref } from "react";
import { View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import FoldingSection from "../shared/FoldingSection";
import TextLink from "../shared/TextLink";

interface RaidStageProps {
  stage: RaidPrepStage;
  /** 1-based, as the website numbers them. */
  step: number;
  /** What it says under its title while shut: the count, or what it is about. */
  summary: string;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  /** The stage after this one, to go on to; null for the last. */
  following: { id: string; step: number; title: string } | null;
  onFollowing: (id: string) => void;
  boxRef: Ref<ComponentRef<typeof View>>;
  children: ReactNode;
}

/** One numbered stage of getting ready. Its contents are made only while it is open. */
export default function RaidStage({ stage, step, summary, isOpen, onToggle, following, onFollowing, boxRef, children }: RaidStageProps) {
  const { spacing } = useTheme();
  return (
    <FoldingSection
      actionLabel={RAID_PREP_MESSAGES.stageLabel(step, stage.title, summary)}
      containerRef={boxRef}
      isOpen={isOpen}
      onToggle={onToggle}
      summary={summary}
      testID={`${RAID_PREP_TEST_IDS.stage}-${stage.id}`}
      title={RAID_PREP_MESSAGES.stageTitle(step, stage.title)}
    >
      {children}
      {following ? (
        <View style={{ marginTop: spacing.xs }}>
          <TextLink isAction label={RAID_PREP_MESSAGES.nextStage(following.step, following.title)} onPress={() => onFollowing(following.id)} />
        </View>
      ) : null}
    </FoldingSection>
  );
}
