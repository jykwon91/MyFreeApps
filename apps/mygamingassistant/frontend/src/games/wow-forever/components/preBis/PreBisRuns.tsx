import { Link } from "react-router-dom";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_DUNGEON_ACCESS } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { chanceText } from "@mygamingassistant/api-client/wow/lib/preBis/chanceText";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { PreBisRun } from "@mygamingassistant/api-client/wow/types/preBis/preBisRun";

/** One checklist per dungeon, most upgrades first: quests to pick up first, what drops, recipes to collect. */
export default function PreBisRuns({ runs, clashes }: { runs: readonly PreBisRun[]; clashes: ReadonlyMap<number, readonly string[]> }) {
  return (
    <ol className="space-y-3">
      {runs.map((run) => (
        <li key={run.instance.id} data-testid="pre-bis-run" className="rounded-xl border bg-card p-3 space-y-2 text-sm">
          <h3 className="font-semibold">
            {run.instance.name}{" "}
            <span className="font-normal text-muted-foreground">{PRE_BIS_COPY.runSlots(run.slots)}</span>
          </h3>
          <p>
            <PreBisMapLink spot={run.instance.entrance} /> <ProvenanceBadge {...PRE_BIS_PROOF.instance} />
          </p>
          {PRE_BIS_DUNGEON_ACCESS[run.instance.id] ? <p>{PRE_BIS_COPY.key} {PRE_BIS_DUNGEON_ACCESS[run.instance.id]}</p> : null}
          {run.quests.length > 0 ? (
            <div>
              <h4 className="font-medium">{PRE_BIS_COPY.beforeYouGo}</h4>
              <ul className="list-disc pl-5">
                {run.quests.map((q) => (
                  <li key={q.questId}>
                    <Link to={questPageHref(q.questId)} className="underline underline-offset-2">
                      {q.title}
                    </Link>{" "}
                    for{" "}
                    {q.rewards.map((reward, index) => (
                      <span key={reward.itemId}>
                        {index > 0 ? ` ${PRE_BIS_COPY.rewardJoin(clashes.has(reward.itemId))} ` : ""}
                        <ItemNameLink itemId={reward.itemId} name={reward.name} /> ({reward.slot}) <ProvenanceBadge {...reward.proof} />
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {run.drops.length > 0 ? (
            <div>
              <h4 className="font-medium">{PRE_BIS_COPY.lootToWatch}</h4>
              <ul className="list-disc pl-5">
                {run.drops.map((d) => (
                  <li key={d.itemId}>
                    <ItemNameLink itemId={d.itemId} name={d.name} /> {PRE_BIS_COPY.dropLine(d.slot, d.mob, chanceText(d.chance))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {run.recipes.length > 0 ? (
            <div>
              <h4 className="font-medium">{PRE_BIS_COPY.recipesHere}</h4>
              <ul className="list-disc pl-5">
                {run.recipes.map((r) => (
                  <li key={r.itemId}>
                    <ItemNameLink itemId={r.itemId} name={r.name} /> {PRE_BIS_COPY.recipeLine(r.mob, chanceText(r.chance))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
