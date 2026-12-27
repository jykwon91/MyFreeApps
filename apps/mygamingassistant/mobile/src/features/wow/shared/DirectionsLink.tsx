import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import MapLink from "./MapLink";

interface DirectionsLinkProps {
  /** Where to: a map zone and coordinates. */
  spot: { zoneId: number; x: number; y: number };
  /** Who or what is there, said after the link for a screen reader. */
  name: string;
  /** What it says in place of "Directions", for a link that has its own wording; a screen reader then hears "<label>: <name>". */
  label?: string;
}

/** "Directions": the World Map with the way to this spot from where you are, as the website's link opens it. A screen reader hears "Directions to <name>", as on the website. */
export default function DirectionsLink({ spot, name, label }: DirectionsLinkProps) {
  const spokenLabel = label === undefined ? DIRECTIONS_COPY.directionsTo(name) : undefined;
  return <MapLink href={directionsHref(spot)} label={label ?? MAP_MESSAGES.directions} name={name} spokenLabel={spokenLabel} />;
}
