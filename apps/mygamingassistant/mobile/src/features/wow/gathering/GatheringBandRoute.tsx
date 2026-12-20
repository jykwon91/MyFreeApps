import { bandZones } from "@mygamingassistant/api-client/wow/gathering/rankZones";
import { bandNodes, currentBandIndex } from "@mygamingassistant/api-client/wow/gathering/routeBand";
import { forFaction } from "@mygamingassistant/api-client/wow/lib/forFaction";
import type { GatheringData } from "@mygamingassistant/api-client/wow/types/gathering/gatheringData";
import type { NodeGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import { useTheme } from "@platform/mobile";
import GatheringBandCard from "./GatheringBandCard";
import RouteStepCard from "./RouteStepCard";

interface GatheringBandRouteProps {
  guide: NodeGatheringGuide;
  data: GatheringData;
  skill: number | null;
  faction: PlayerFaction;
  level: number | null;
}

/** The route as one card per skill band, with the ranks to train between them; your band is marked. */
export default function GatheringBandRoute({ guide, data, skill, faction, level }: GatheringBandRouteProps) {
  const { spacing } = useTheme();
  const current = currentBandIndex(guide.route, skill);
  return (
    <View style={{ gap: spacing.sm }}>
      {guide.route.map((step, index) => {
        const key = `${step.skill}-${step.name}`;
        if (step.kind !== "craft") return <RouteStepCard columns={guide.routeColumns} faction={faction} key={key} step={step} />;
        const nodes = bandNodes(step, data.nodes);
        return (
          <GatheringBandCard
            isCurrent={index === current}
            key={key}
            nodes={nodes}
            skillRange={step.skill}
            tip={forFaction(step.source, faction)}
            zones={bandZones({ nodes, allNodes: data.nodes, skillRange: step.skill, skill, faction, level, zoneById: data.zoneById })}
          />
        );
      })}
    </View>
  );
}
