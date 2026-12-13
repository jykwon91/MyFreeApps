import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Link } from "react-router-dom";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import RaidPrepTick from "@/games/wow-forever/components/raidPrep/RaidPrepTick";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DRAKEFIRE_AMULET } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { useAttunement } from "@mygamingassistant/api-client/wow/hooks/useAttunement";
import { stepTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { RaidPrepAttunementStep } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepAttunementStep";

interface RaidAttunementProps {
  steps: readonly RaidPrepAttunementStep[];
  faction: PlayerFaction;
  ticks: Checklist;
  /** The amulet is in hand, so the whole chain is done. */
  hasKey: boolean;
  onToggleKey: () => void;
}

/** The Onyxia quest chain in order, one tick per quest; having the amulet finishes all of it. */
export default function RaidAttunement({ steps, faction, ticks, hasKey, onToggleKey }: RaidAttunementProps) {
  const details = useAttunement(steps, faction);
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <RaidPrepTick checked={hasKey} onToggle={onToggleKey}>
        I have the Drakefire Amulet
      </RaidPrepTick>
      <p className="text-sm">
        <ItemNameLink itemId={DRAKEFIRE_AMULET} name="Drakefire Amulet" withIcon /> <ProvenanceBadge {...RAID_PREP_PROOF.announced} />
      </p>
      <p className="text-xs text-muted-foreground">
        Who gives each quest, where, and the goals: <ProvenanceBadge {...PRE_BIS_PROOF.questSteps} />
      </p>
      <ol className="space-y-2 border-t pt-2">
        {steps.map((step, index) => {
          const id = stepTickId(step);
          const detail = step.questId === null ? undefined : details?.get(step.questId);
          return (
            <li key={id} data-testid="raid-prep-quest" className="text-sm">
              <RaidPrepTick checked={hasKey || ticks.checked.has(id)} onToggle={() => ticks.toggle(id)}>
                {index + 1}. {step.title}
              </RaidPrepTick>
              <div className="ml-8 space-y-0.5 text-muted-foreground">
                <p>
                  {step.questId === null ? (
                    <>
                      <ProvenanceBadge {...RAID_PREP_PROOF.namedOnly} /> Where to pick it up isn&apos;t in the data yet.
                    </>
                  ) : (
                    <>
                      <Link to={`/wow-forever/quests/${step.questId}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
                        Quest page
                      </Link>{" "}
                      <ProvenanceBadge {...(step.inApi ? RAID_PREP_PROOF.apiQuest : RAID_PREP_PROOF.namedOnly)} />
                    </>
                  )}
                </p>
                {detail ? (
                  <>
                    <p>
                      Level {detail.minLevel}. Get it: {detail.giver ? detail.giver.name : "not in the data"}{" "}
                      {detail.giver?.insideDungeon ? "(inside a dungeon) " : null}
                      {detail.giver && !detail.giver.insideDungeon ? <PreBisMapLink spot={detail.giver.spot} /> : null}
                    </p>
                    {detail.objectives.length > 0 ? (
                      <p>Do: {detail.objectives.map((o) => `${o.name}${o.count > 1 ? ` x${o.count}` : ""}`).join(", ")}</p>
                    ) : null}
                    {detail.turnIn ? (
                      <p>
                        Turn in: {detail.turnIn.name} <PreBisMapLink spot={detail.turnIn.spot} />
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
