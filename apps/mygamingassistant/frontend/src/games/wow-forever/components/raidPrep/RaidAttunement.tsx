import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Link } from "react-router-dom";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import RaidPrepTick from "@/games/wow-forever/components/raidPrep/RaidPrepTick";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DRAKEFIRE_AMULET } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { useAttunementLoad } from "@mygamingassistant/api-client/wow/hooks/useAttunementLoad";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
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
  const load = useAttunementLoad(steps, faction);
  // Until the details load (or if they never do) the quest names still show, each with its quest page.
  const details = load.status === "ready" ? load.data : null;
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <RaidPrepTick checked={hasKey} onToggle={onToggleKey}>
        {RAID_PREP_COPY.amuletTick}
      </RaidPrepTick>
      <p className="text-sm">
        <ItemNameLink itemId={DRAKEFIRE_AMULET} name={RAID_PREP_COPY.amuletName} withIcon /> <ProvenanceBadge {...RAID_PREP_PROOF.announced} />
      </p>
      <p className="text-xs text-muted-foreground">
        {RAID_PREP_COPY.questsLead} <ProvenanceBadge {...PRE_BIS_PROOF.questSteps} />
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
                      <ProvenanceBadge {...RAID_PREP_PROOF.namedOnly} /> {RAID_PREP_COPY.questNotPlaced}
                    </>
                  ) : (
                    <>
                      <Link to={`/wow-forever/quests/${step.questId}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
                        {RAID_PREP_COPY.questPage}
                      </Link>{" "}
                      <ProvenanceBadge {...(step.inApi ? RAID_PREP_PROOF.apiQuest : RAID_PREP_PROOF.namedOnly)} />
                    </>
                  )}
                </p>
                {detail ? (
                  <>
                    <p>
                      {RAID_PREP_COPY.levelGetIt(detail.minLevel)} {detail.giver ? detail.giver.name : RAID_PREP_COPY.notInDataShort}{" "}
                      {detail.giver?.insideDungeon ? `${RAID_PREP_COPY.insideDungeon} ` : null}
                      {detail.giver && !detail.giver.insideDungeon ? <PreBisMapLink spot={detail.giver.spot} /> : null}
                    </p>
                    {detail.objectives.length > 0 ? (
                      <p>{RAID_PREP_COPY.doLabel} {detail.objectives.map((o) => RAID_PREP_COPY.objective(o.name, o.count)).join(", ")}</p>
                    ) : null}
                    {detail.turnIn ? (
                      <p>
                        {RAID_PREP_COPY.turnInLabel} {detail.turnIn.name} <PreBisMapLink spot={detail.turnIn.spot} />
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
