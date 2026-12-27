import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { npcDirectionsHref } from "@mygamingassistant/api-client/wow/lib/worldMap/npcMapHref";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import MapLink from "./MapLink";

interface NpcDirectionsLinkProps {
  npc: { npcId: number; name: string };
}

/** "Directions" to an NPC: the World Map with the way there from where you are, as the website's link opens it. A screen reader hears "Directions to <name>". */
export default function NpcDirectionsLink({ npc }: NpcDirectionsLinkProps) {
  return <MapLink href={npcDirectionsHref(npc.npcId)} label={MAP_MESSAGES.directions} name={npc.name} spokenLabel={DIRECTIONS_COPY.directionsTo(npc.name)} />;
}
