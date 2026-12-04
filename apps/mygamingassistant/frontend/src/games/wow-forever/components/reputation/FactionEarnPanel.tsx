import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { REPUTATION_EARN_SHOWN, REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { levelRange, questsFor } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { FactionEarn } from "@mygamingassistant/api-client/wow/types/reputation/factionEarn";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FactionEarnPanelProps {
  earn: FactionEarn | null;
  faction: PlayerFaction;
}

/** How to earn the faction's standing, per Classic data: top quests, creatures to farm and instances. */
export default function FactionEarnPanel({ earn, faction }: FactionEarnPanelProps) {
  const quests = questsFor(earn?.quests ?? [], faction).slice(0, REPUTATION_EARN_SHOWN);
  const kills = questsFor(earn?.kills ?? [], faction).slice(0, REPUTATION_EARN_SHOWN);
  if (!earn || quests.length + kills.length + earn.instances.length === 0) {
    return <p className="text-sm text-muted-foreground" data-testid="faction-earn-unknown">{REPUTATION_TEXT.noEarn}</p>;
  }
  return (
    <details className="rounded-lg border bg-muted/20 p-3 text-sm" data-testid="faction-earn">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">
        How to earn it <ProvenanceBadge provenance={PROVENANCE.classic} />
      </summary>
      <div className="mt-2 space-y-3">
        {quests.length > 0 ? (
          <section className="space-y-1">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Quests ({earn.questCount[faction]} in all, most reputation first)
            </h4>
            <ul className="space-y-1">
              {quests.map((q) => (
                <li key={q.id}>
                  {q.title} <span className="text-muted-foreground">· level {q.level} · +{q.value}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {kills.length > 0 ? (
          <section className="space-y-1">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Creatures to kill ({earn.killCount[faction]} in all, most common first)
            </h4>
            <ul className="space-y-2">
              {kills.map((k) => (
                <li key={k.npcId} className="flex flex-wrap items-start justify-between gap-x-3">
                  <span className="min-w-0">
                    {k.name}{" "}
                    <span className="text-muted-foreground">
                      · {levelRange([k.levelMin, k.levelMax])} · +{k.value} up to {k.maxRank} · {k.spot.zoneName}
                    </span>
                  </span>
                  <FoodDirectionsLink spot={k.spot} name={k.name} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {earn.instances.length > 0 ? (
          <section className="space-y-1">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Instances</h4>
            <ul className="space-y-1">
              {earn.instances.map((i) => (
                <li key={i.name}>
                  {i.name}{" "}
                  <span className="text-muted-foreground">
                    · kinds of creature: {i.creatures} · up to +{i.value} a kill, up to {i.maxRank}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </details>
  );
}
