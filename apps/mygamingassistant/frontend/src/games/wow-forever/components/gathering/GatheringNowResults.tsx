import { Link } from "react-router-dom";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import GatheringNowCard from "@/games/wow-forever/components/gathering/GatheringNowCard";
import GatheringZoneList from "@/games/wow-forever/components/gathering/GatheringZoneList";
import { goldLinkText } from "@mygamingassistant/api-client/wow/gathering/goldLinkText";
import { hrefWithSkill } from "@mygamingassistant/api-client/wow/lib/professions/skillHref";
import { gatherNow } from "@mygamingassistant/api-client/wow/gathering/gatherNow";
import { rankZones } from "@mygamingassistant/api-client/wow/gathering/rankZones";
import type { GatheringData } from "@mygamingassistant/api-client/wow/types/gathering/gatheringData";
import type { NodeGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface GatheringNowResultsProps {
  guide: NodeGatheringGuide;
  data: GatheringData;
  skill: number | null;
  faction: PlayerFaction;
  level: number | null;
}

/** For your skill: the nodes worth skill now, and the zones to go to. */
export default function GatheringNowResults({ guide, data, skill, faction, level }: GatheringNowResultsProps) {
  const zones = rankZones({ nodes: data.nodes, skill, faction, level, zoneById: data.zoneById });
  return (
    <>
      <GatheringNowCard now={gatherNow(data.nodes, skill)} verb={guide.verb} />
      <GatheringZoneList zones={zones} />
      {guide.goldHref ? (
        <Link to={hrefWithSkill(guide.goldHref, skill)} className={DETAIL_LINK}>
          {goldLinkText(guide.nodeLabel)}
        </Link>
      ) : null}
    </>
  );
}
