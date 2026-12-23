import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { PreBisQuestStep } from "@mygamingassistant/api-client/wow/types/preBis/preBisQuestStep";
import type { RaidPrepAttunementStep } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepAttunementStep";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import CheckRow from "../checklists/CheckRow";
import PreBisPlace from "../preBis/PreBisPlace";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface RaidAttunementStepProps {
  step: RaidPrepAttunementStep;
  /** "1. Title": the step's number and name, which is also what the tick reads. */
  title: string;
  isChecked: boolean;
  /** Its details are still loading: an outline stands where they will be. */
  isLoading: boolean;
  /** Ticked because the amulet is held, so the box can't be changed. */
  isLocked: boolean;
  onToggle: () => void;
  /** Who gives it, what to do and where to turn it in; undefined while that loads or when it didn't. */
  detail: PreBisQuestStep | undefined;
}

/** One quest of the chain: its tick, its quest page, and (once loaded) who gives it, the goals and where to hand it in, with the places on the World Map. */
export default function RaidAttunementStep({ step, title, isChecked, isLoading, isLocked, onToggle, detail }: RaidAttunementStepProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={RAID_PREP_TEST_IDS.quest}>
      <CheckRow hint={isLocked ? RAID_PREP_COPY.questDoneByAmulet : undefined} isChecked={isChecked} isDisabled={isLocked} label={title} onToggle={onToggle} />
      {step.questId === null ? (
        <>
          <View style={{ alignSelf: "flex-start" }}>
            <ProvenanceBadge {...RAID_PREP_PROOF.namedOnly} />
          </View>
          <Text style={body}>{RAID_PREP_COPY.questNotPlaced}</Text>
        </>
      ) : (
        <>
          <WowLink fallback={<Text style={body}>{RAID_PREP_COPY.questPage}</Text>} href={questPageHref(step.questId)}>
            {(open) => <TextLink accessibilityLabel={RAID_PREP_MESSAGES.questPageLabel(RAID_PREP_COPY.questPage, step.title)} label={RAID_PREP_COPY.questPage} onPress={open} />}
          </WowLink>
          <View style={{ alignSelf: "flex-start" }}>
            <ProvenanceBadge {...(step.inApi ? RAID_PREP_PROOF.apiQuest : RAID_PREP_PROOF.namedOnly)} />
          </View>
        </>
      )}
      {isLoading && step.questId !== null ? (
        <LoadingRegion label={RAID_PREP_MESSAGES.loadingQuests} style={{ gap: spacing.xs }} testID={RAID_PREP_TEST_IDS.questsSkeleton}>
          <Skeleton height={fontSize.md} width="80%" />
          <Skeleton height={fontSize.md} width="60%" />
        </LoadingRegion>
      ) : null}
      {detail ? (
        <View style={{ gap: spacing.xs }} testID={RAID_PREP_TEST_IDS.questDetail}>
          <Text style={body}>{`${RAID_PREP_COPY.levelGetIt(detail.minLevel)} ${detail.giver ? detail.giver.name : RAID_PREP_COPY.notInDataShort}${detail.giver?.insideDungeon ? ` ${RAID_PREP_COPY.insideDungeon}` : ""}`}</Text>
          {detail.giver && !detail.giver.insideDungeon ? <PreBisPlace spot={detail.giver.spot} /> : null}
          {detail.objectives.length > 0 ? <Text style={body}>{`${RAID_PREP_COPY.doLabel} ${detail.objectives.map((o) => RAID_PREP_COPY.objective(o.name, o.count)).join(", ")}`}</Text> : null}
          {detail.turnIn ? (
            <>
              <Text style={body}>{`${RAID_PREP_COPY.turnInLabel} ${detail.turnIn.name}`}</Text>
              <PreBisPlace spot={detail.turnIn.spot} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
