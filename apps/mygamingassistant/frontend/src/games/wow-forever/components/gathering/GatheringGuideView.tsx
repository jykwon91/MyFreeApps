import MobGatheringGuideView from "@/games/wow-forever/components/gathering/MobGatheringGuideView";
import NodeGatheringGuideView from "@/games/wow-forever/components/gathering/NodeGatheringGuideView";
import { GATHERING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { GATHERING_KIND } from "@mygamingassistant/api-client/wow/types/gathering/gatheringKind";
import type { GatheringProfession } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface GatheringGuideViewProps {
  profession: GatheringProfession;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** A gathering profession's guide — from nodes on the ground or from mobs, as its `kind` says. */
export default function GatheringGuideView({ profession, ...player }: GatheringGuideViewProps) {
  const guide = GATHERING_GUIDES[profession];
  switch (guide.kind) {
    case GATHERING_KIND.nodes:
      return <NodeGatheringGuideView key={profession} profession={profession} guide={guide} {...player} />;
    case GATHERING_KIND.mobs:
      return <MobGatheringGuideView key={profession} profession={profession} guide={guide} {...player} />;
  }
}
