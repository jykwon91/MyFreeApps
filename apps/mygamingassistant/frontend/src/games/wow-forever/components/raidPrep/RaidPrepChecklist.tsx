import { useMemo } from "react";
import LevelCapNote from "@/games/wow-forever/components/shared/LevelCapNote";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import PreBisEnchants from "@/games/wow-forever/components/preBis/PreBisEnchants";
import RaidAttunement from "@/games/wow-forever/components/raidPrep/RaidAttunement";
import RaidDuties from "@/games/wow-forever/components/raidPrep/RaidDuties";
import RaidFactLine from "@/games/wow-forever/components/raidPrep/RaidFactLine";
import RaidGearSummary from "@/games/wow-forever/components/raidPrep/RaidGearSummary";
import RaidPrepSection from "@/games/wow-forever/components/raidPrep/RaidPrepSection";
import RaidPrepSummary from "@/games/wow-forever/components/raidPrep/RaidPrepSummary";
import RaidResistGear from "@/games/wow-forever/components/raidPrep/RaidResistGear";
import RaidSupplies from "@/games/wow-forever/components/raidPrep/RaidSupplies";
import { levelText } from "@mygamingassistant/api-client/wow/lib/raidPrep/levelText";
import { levelCap, playerLevel } from "@mygamingassistant/api-client/wow/data/levelCap";
import OwnedBagsNotice from "@/games/wow-forever/components/owned/OwnedBagsNotice";
import { PRE_BIS_HAVE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { RAID_GROUP_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidGroupNotes";
import { DRAKEFIRE_AMULET, RAID_PREP_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { useOwnedItems } from "@mygamingassistant/api-client/wow/hooks/useOwnedItems";
import { heldItemIds } from "@mygamingassistant/api-client/wow/lib/owned/heldItemIds";
import { autoSupplyTickIds } from "@mygamingassistant/api-client/wow/lib/raidPrep/autoSupplyTickIds";
import { consumablesFor } from "@mygamingassistant/api-client/wow/lib/raidPrep/consumablesFor";
import { stageProgress } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import { raidPrepStages } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepStages";
import type { PreBisPlanState } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";

interface RaidPrepChecklistProps {
  raid: RaidPrepRaid;
  prep: RaidPrepData;
  sources: SourceLookup;
  settings: GearSettings;
  onChange: (patch: Partial<GearSettings>) => void;
  gear: GearDataState;
  plan: PreBisPlanState;
}

/** One raid's to-do list, in the order to do it. */
export default function RaidPrepChecklist({ raid, prep, sources, settings, onChange, gear, plan }: RaidPrepChecklistProps) {
  const ticks = useChecklist(RAID_PREP_STORAGE_KEY);
  const have = useChecklist(PRE_BIS_HAVE_STORAGE_KEY);
  const items = useOwnedItems(settings.classId);
  const owned = useMemo(() => new Set([...have.checked, ...heldItemIds(items)]), [have.checked, items]);
  const steps = raid.attunement ? prep.attunement[settings.faction] : [];
  const hasKey = raid.attunement && owned.has(String(DRAKEFIRE_AMULET));
  const supplies = consumablesFor(prep, raid.key, settings.classId, settings.specId);
  const autoSupplies = useMemo(() => autoSupplyTickIds(raid.key, supplies, items), [raid.key, supplies, items]);
  const ticked = useMemo(() => new Set([...ticks.checked, ...autoSupplies]), [ticks.checked, autoSupplies]);
  const ready = plan.status === "ready" ? plan.plan : null;
  const stages = raidPrepStages({
    raid,
    classId: settings.classId,
    level: settings.level,
    steps,
    hasKey,
    plan: ready,
    supplies,
    ticked,
    owned,
  });
  const section = (id: string) => {
    const index = stages.findIndex((s) => s.id === id);
    const stage = stages[index];
    return { id, step: index + 1, title: stage.title, progress: stageProgress(stage) };
  };
  const planFallback =
    plan.status === "error" ? (
      <LoadErrorRetry message="Couldn't load your gear plan." onRetry={plan.retry} retrying={plan.retrying} />
    ) : (
      <div className="h-32 animate-pulse rounded-xl bg-muted" data-testid="raid-prep-plan-skeleton" />
    );

  return (
    <div className="space-y-6">
      <OwnedBagsNotice owned={items} />
      <RaidPrepSummary raidName={raid.name} stages={stages} />
      <RaidPrepSection {...section("entry")}>
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <RaidFactLine fact={raid.summary} />
          <RaidFactLine fact={raid.entrance} />
          <RaidFactLine fact={raid.entry} />
          {raid.key === "hyjal_summit" ? (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-2">The {prep.hyjalBosses.length} bosses in order</summary>
              <p className="text-sm text-muted-foreground">
                {prep.hyjalBosses.join(", ")} <ProvenanceBadge {...RAID_PREP_PROOF.client} />
              </p>
            </details>
          ) : null}
          {raid.key === "barrow_deeps" ? (
            <p className="text-sm text-muted-foreground">
              Boss names and loot aren&apos;t published yet. <ProvenanceBadge {...RAID_PREP_PROOF.notAnnounced} />
            </p>
          ) : null}
          <div className="w-32">
            <NumberField label="Your level" value={settings.level} min={1} max={levelCap()} onChange={(level) => onChange({ level: playerLevel(level) })} />
            <LevelCapNote />
          </div>
          <p className="text-sm" data-testid="raid-prep-level">
            {levelText(settings.level)}
          </p>
        </div>
        {raid.attunement ? <RaidAttunement steps={steps} faction={settings.faction} ticks={ticks} hasKey={hasKey} onToggleKey={() => have.toggle(String(DRAKEFIRE_AMULET))} /> : null}
      </RaidPrepSection>
      <RaidPrepSection {...section("gear")}>
        {ready ? <RaidGearSummary plan={ready} have={have} owned={items} /> : planFallback}
      </RaidPrepSection>
      <RaidPrepSection {...section("resistance")}>
        <div className="rounded-xl border bg-card p-3">
          <RaidFactLine fact={raid.resistance} />
        </div>
        {raid.resistStat ? <RaidResistGear data={gear} settings={settings} have={have} owned={items} /> : null}
      </RaidPrepSection>
      <RaidPrepSection {...section("enchants")}>{ready ? <PreBisEnchants plan={ready} have={have} /> : planFallback}</RaidPrepSection>
      <RaidPrepSection {...section("reputation")}>
        <p className="rounded-xl border bg-card p-3 text-sm">
          Blizzard announced no reputation requirement for this raid. <ProvenanceBadge {...RAID_PREP_PROOF.notAnnounced} />
        </p>
      </RaidPrepSection>
      <RaidPrepSection {...section("duties")}>
        <RaidDuties raid={raid.key} classId={settings.classId} ticks={ticks} />
      </RaidPrepSection>
      <RaidPrepSection {...section("group")}>
        <div className="space-y-2 rounded-xl border bg-card p-3 text-sm">
          <p>
            Blizzard publishes no required composition. Rules of thumb: <ProvenanceBadge {...RAID_PREP_PROOF.classicAdvice} />
          </p>
          <ul className="list-disc pl-5">
            {RAID_GROUP_NOTES[raid.size].map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </RaidPrepSection>
      <RaidPrepSection {...section("supplies")}>
        <RaidSupplies raid={raid.key} rows={supplies} data={prep} sources={sources} ticks={ticks} owned={items} />
      </RaidPrepSection>
    </div>
  );
}
