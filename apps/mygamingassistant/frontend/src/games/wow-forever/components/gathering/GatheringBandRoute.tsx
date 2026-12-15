import GatheringBandCard from "@/games/wow-forever/components/gathering/GatheringBandCard";
import RouteRow from "@/games/wow-forever/components/professions/RouteRow";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { forFaction } from "@mygamingassistant/api-client/wow/lib/forFaction";
import { bandZones } from "@mygamingassistant/api-client/wow/gathering/rankZones";
import { bandNodes, currentBandIndex } from "@mygamingassistant/api-client/wow/gathering/routeBand";
import type { GatheringData } from "@mygamingassistant/api-client/wow/types/gathering/gatheringData";
import type { NodeGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface GatheringBandRouteProps {
  guide: NodeGatheringGuide;
  data: GatheringData;
  skill: number | null;
  faction: PlayerFaction;
  level: number | null;
}

/** The leveling route as one card per skill band, with the ranks to train between them. */
export default function GatheringBandRoute({ guide, data, skill, faction, level }: GatheringBandRouteProps) {
  const current = currentBandIndex(guide.route, skill);
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground" data-testid="route-provenance">
        This route: <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
      </p>
      <ol className="space-y-2">
        {guide.route.map((step, index) => {
          const key = `${step.skill}-${step.name}`;
          if (step.kind !== "craft") {
            return (
              <li key={key} className="overflow-hidden rounded-xl border bg-card">
                <ol>
                  <RouteRow step={step} faction={faction} showChip={false} materialsLabel={guide.routeColumns.materials} sourceLabel={guide.routeColumns.source} />
                </ol>
              </li>
            );
          }
          const nodes = bandNodes(step, data.nodes);
          return (
            <GatheringBandCard
              key={key}
              skillRange={step.skill}
              nodes={nodes}
              zones={bandZones({ nodes, allNodes: data.nodes, skillRange: step.skill, skill, faction, level, zoneById: data.zoneById })}
              tip={forFaction(step.source, faction)}
              current={index === current}
            />
          );
        })}
      </ol>
    </div>
  );
}
