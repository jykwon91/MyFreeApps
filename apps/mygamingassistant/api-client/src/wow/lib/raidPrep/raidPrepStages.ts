import { OWNED_COPY } from "../../data/owned/ownedCopy";
import { RAID_DUTIES } from "../../data/raidPrep/raidDuties";
import { RAID_LEVEL } from "../../data/raidPrep/raidPrepConfig";
import { enchantHaveId } from "../preBis/preBisPlanView";
import { countDone } from "./raidPrepProgress";
import { dutyTickId, stepTickId, supplyTickId } from "./raidPrepIds";
import type { WowClassId } from "../../data/classes";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepAttunementStep } from "../../types/raidPrep/raidPrepAttunementStep";
import type { RaidPrepRaid } from "../../types/raidPrep/raidPrepRaid";
import type { RaidPrepStage } from "../../types/raidPrep/raidPrepStage";

interface StageInput {
  raid: RaidPrepRaid;
  classId: WowClassId;
  level: number | null;
  /** The attunement for the player's faction; empty for a raid with none. */
  steps: readonly RaidPrepAttunementStep[];
  hasKey: boolean;
  /** Null while the pre-raid plan loads. */
  plan: PreBisPlan | null;
  supplies: readonly ConsumableRow[];
  /** Raid preparation ticks, and the Pre-raid BiS page's "have it" ticks plus what's worn. */
  ticked: ReadonlySet<string>;
  owned: ReadonlySet<string>;
}

/** The stages in the order to do them: what takes longest first, what expires last. */
export function raidPrepStages({ raid, classId, level, steps, hasKey, plan, supplies, ticked, owned }: StageInput): RaidPrepStage[] {
  const stepIds = steps.map(stepTickId);
  const levelDone = level !== null && level >= RAID_LEVEL ? 1 : 0;
  const picks = plan?.slots.flatMap((s) => (s.pick ? [String(s.pick.ranked.item.id)] : [])) ?? [];
  const enchants = plan?.enchants.map((e) => enchantHaveId(e.best.recipe.spell)) ?? [];
  const duties = RAID_DUTIES[classId].map((d) => dutyTickId(raid.key, classId, d.key));
  const supplyIds = supplies.map(([id]) => supplyTickId(raid.key, id));
  const stage = (id: string, title: string, done = 0, total = 0): RaidPrepStage => ({ id, title, done, total });
  return [
    stage("entry", "Get in", levelDone + (hasKey ? stepIds.length : countDone(stepIds, ticked)), 1 + stepIds.length),
    stage("gear", "Gear", countDone(picks, owned), picks.length),
    stage("resistance", "Resistance"),
    stage("enchants", "Enchants", countDone(enchants, owned), enchants.length),
    stage("reputation", "Reputation"),
    stage("duties", "Your class's jobs", countDone(duties, ticked), duties.length),
    stage("group", "Group make-up"),
    stage("supplies", OWNED_COPY.suppliesStage, countDone(supplyIds, ticked), supplyIds.length),
  ];
}
