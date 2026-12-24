import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import { heldItemIds } from "@mygamingassistant/api-client/wow/lib/owned/heldItemIds";
import { PRE_BIS_HAVE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { RAID_GROUP_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidGroupNotes";
import { DRAKEFIRE_AMULET, RAID_PREP_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { useOwnedItems } from "@mygamingassistant/api-client/wow/hooks/useOwnedItems";
import type { PreBisPlanState } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { consumablesFor } from "@mygamingassistant/api-client/wow/lib/raidPrep/consumablesFor";
import { raidPrepStages } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepStages";
import { tickedWithSupplies } from "@mygamingassistant/api-client/wow/lib/raidPrep/tickedWithSupplies";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { RaidPrepAttunementStep } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepAttunementStep";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import { useTheme } from "@platform/mobile";
import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRaidPrepAnnouncement } from "../../../hooks/useRaidPrepAnnouncement";
import { useRaidStageOpen } from "../../../hooks/useRaidStageOpen";
import { raidStageSummary } from "../../../utils/raidStageSummary";
import PreBisEnchantsSection from "../preBis/PreBisEnchantsSection";
import PreBisOwnedNotice from "../preBis/PreBisOwnedNotice";
import RaidAttunement from "./RaidAttunement";
import RaidDutiesStage from "./RaidDutiesStage";
import RaidEntryStage from "./RaidEntryStage";
import RaidFactStage from "./RaidFactStage";
import RaidGearStage from "./RaidGearStage";
import RaidPlanGate from "./RaidPlanGate";
import RaidResistStage from "./RaidResistStage";
import RaidStage from "./RaidStage";
import RaidSuppliesStage from "./RaidSuppliesStage";
import RaidSummaryCard from "./RaidSummaryCard";

const NO_STEPS: readonly RaidPrepAttunementStep[] = [];

interface RaidPrepChecklistProps {
  raid: RaidPrepRaid;
  prep: RaidPrepData;
  sources: SourceLookup;
  settings: GearSettings;
  onChange: (patch: Partial<GearSettings>) => void;
  plan: PreBisPlanState;
  gear: GearDataState;
}

/** One raid's to-do list as numbered stages, one open at a time, starting with the next one to do. Mount it per raid: another raid starts over. */
export default function RaidPrepChecklist({ raid, prep, sources, settings, onChange, plan, gear }: RaidPrepChecklistProps) {
  const { spacing } = useTheme();
  const ticks = useChecklist(RAID_PREP_STORAGE_KEY);
  const have = useChecklist(PRE_BIS_HAVE_STORAGE_KEY);
  const items = useOwnedItems(settings.classId);
  const character = useSelectedCharacter();
  const owned = useMemo(() => new Set([...have.checked, ...heldItemIds(items)]), [have.checked, items]);
  const steps = raid.attunement ? prep.attunement[settings.faction] : NO_STEPS;
  const hasKey = raid.attunement && owned.has(String(DRAKEFIRE_AMULET));
  const supplies = consumablesFor(prep, raid.key, settings.classId, settings.specId);
  const ticked = useMemo(() => tickedWithSupplies(raid.key, supplies, items, ticks.checked), [raid.key, supplies, items, ticks.checked]);
  const stages = raidPrepStages({
    raid,
    classId: settings.classId,
    level: settings.level,
    steps,
    hasKey,
    plan: plan.status === "ready" ? plan.plan : null,
    supplies,
    ticked,
    owned,
  });
  const [interactions, setInteractions] = useState(0);
  const interact = () => setInteractions((count) => count + 1);
  const toggle = (list: Checklist) => (id: string) => {
    interact();
    return list.toggle(id);
  };
  // The counts the next stage comes from: the plan, and the worn gear the character's answer brings.
  const isSettled = plan.status !== "loading" && !character.isLoading;
  const { open, setOpen, boxRef } = useRaidStageOpen(stages, isSettled);
  useRaidPrepAnnouncement(stages, interactions);

  const content: Readonly<Record<string, ReactNode>> = {
    entry: (
      <RaidEntryStage
        level={settings.level}
        onLevel={(level) => {
          interact();
          onChange({ level });
        }}
        prep={prep}
        raid={raid}
        attunement={
          raid.attunement ? (
            <RaidAttunement faction={settings.faction} amuletStatus={ownershipStatus(items, DRAKEFIRE_AMULET)} hasKey={hasKey} onToggleKey={() => toggle(have)(String(DRAKEFIRE_AMULET))} onToggleStep={toggle(ticks)} steps={steps} ticks={ticks} />
          ) : null
        }
      />
    ),
    gear: <RaidPlanGate state={plan}>{(ready) => <RaidGearStage have={have} onToggle={toggle(have)} owned={items} plan={ready} />}</RaidPlanGate>,
    resistance: <RaidResistStage gear={gear} have={have} onToggle={toggle(have)} owned={items} raid={raid} settings={settings} />,
    enchants: <RaidPlanGate state={plan}>{(ready) => <PreBisEnchantsSection have={have} hideHeading onToggle={toggle(have)} plan={ready} />}</RaidPlanGate>,
    reputation: <RaidFactStage proof={RAID_PREP_PROOF.notAnnounced} text={RAID_PREP_COPY.noReputation} />,
    duties: <RaidDutiesStage classId={settings.classId} onToggle={toggle(ticks)} raid={raid.key} ticks={ticks} />,
    group: <RaidFactStage bullets={RAID_GROUP_NOTES[raid.size]} proof={RAID_PREP_PROOF.raidingAdvice} text={RAID_PREP_COPY.groupLead} />,
    supplies: <RaidSuppliesStage data={prep} onInteract={interact} owned={items} raid={raid.key} rows={supplies} sources={sources} ticks={ticks} />,
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <PreBisOwnedNotice owned={items} />
      <RaidSummaryCard isSettled={isSettled} onGoToNext={(id) => setOpen(id, true)} raidName={raid.name} stages={stages} />
      {stages.map((stage, index) => {
        const following = stages[index + 1];
        return (
          <RaidStage
            boxRef={boxRef(stage.id)}
            following={following ? { id: following.id, step: index + 2, title: following.title } : null}
            isOpen={open === stage.id}
            key={stage.id}
            onFollowing={(id) => setOpen(id, true)}
            onToggle={(isOpen) => setOpen(stage.id, isOpen)}
            stage={stage}
            step={index + 1}
            summary={raidStageSummary(stage, plan.status)}
          >
            {content[stage.id]}
          </RaidStage>
        );
      })}
    </View>
  );
}
