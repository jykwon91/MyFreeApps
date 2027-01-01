import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { DRAKEFIRE_AMULET } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { useAttunementLoad } from "@mygamingassistant/api-client/wow/hooks/useAttunementLoad";
import { stepTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { ownershipLocked } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLocked";
import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { RaidPrepAttunementStep } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepAttunementStep";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RAID_PREP_ITEM_ICON_SIZE, RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import CheckRow from "../checklists/CheckRow";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RaidAttunementStep from "./RaidAttunementStep";

interface RaidAttunementProps {
  steps: readonly RaidPrepAttunementStep[];
  faction: PlayerFaction;
  ticks: Checklist;
  /** The amulet is in hand, so the whole chain is done. */
  hasKey: boolean;
  /** What the worn gear and saved bags say about the amulet: when they show it, the tick is theirs and can't be changed here. */
  amuletStatus: OwnershipStatus;
  onToggleKey: () => void;
  /** Told when a quest is ticked or unticked, for the stage's announcement. */
  onToggleStep: (id: string) => void;
}

/** The Onyxia quest chain in order, one tick per quest; having the Drakefire Amulet finishes all of it. Who gives each quest, and where, loads with the stage. */
export default function RaidAttunement({ steps, faction, ticks, hasKey, amuletStatus, onToggleKey, onToggleStep }: RaidAttunementProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const load = useAttunementLoad(steps, faction);
  const isLocked = ownershipLocked(amuletStatus);
  const details = load.status === "ready" ? load.data : null;
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <View style={{ gap: spacing.md }} testID={RAID_PREP_TEST_IDS.attunement}>
      <View style={box}>
        <CheckRow hint={isLocked ? ownershipLabel(amuletStatus, false) : undefined} isChecked={hasKey} isDisabled={isLocked} label={RAID_PREP_COPY.amuletTick} onToggle={onToggleKey} testID={RAID_PREP_TEST_IDS.amulet} />
        <ItemNameWithIcon itemId={DRAKEFIRE_AMULET} name={RAID_PREP_COPY.amuletName} size={RAID_PREP_ITEM_ICON_SIZE} />
        <View style={{ alignSelf: "flex-start" }}>
          <ProvenanceBadge {...RAID_PREP_PROOF.announced} />
        </View>
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RAID_PREP_COPY.questsLead}</Text>
        <View style={{ alignSelf: "flex-start" }}>
          <ProvenanceBadge {...PRE_BIS_PROOF.questSteps} />
        </View>
      </View>
      {load.status === "loading" ? (
        <LoadingRegion label={RAID_PREP_MESSAGES.loadingQuests} style={{ alignSelf: "stretch" }} testID={RAID_PREP_TEST_IDS.questsSkeleton}>
          <Skeleton height={fontSize.md} width="60%" />
        </LoadingRegion>
      ) : null}
      {load.status === "error" ? (
        <SectionError isRetrying={load.retrying} message={RAID_PREP_MESSAGES.questsFailed} onRetry={load.retry} retryingLabel={RAID_PREP_MESSAGES.retrying} retryLabel={RAID_PREP_MESSAGES.retry} />
      ) : null}
      {steps.map((step, index) => {
        const id = stepTickId(step);
        return (
          <RaidAttunementStep
            detail={step.questId === null ? undefined : details?.get(step.questId)}
            isChecked={hasKey || ticks.checked.has(id)}
            isLoading={load.status === "loading"}
            isLocked={hasKey}
            key={id}
            onToggle={() => onToggleStep(id)}
            step={step}
            title={RAID_PREP_MESSAGES.stageTitle(index + 1, step.title)}
          />
        );
      })}
    </View>
  );
}
