import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import MapLink from "./MapLink";

interface DirectionsLinkProps {
  /** Where to: a map zone and coordinates. */
  spot: { zoneId: number; x: number; y: number };
  /** Who or what is there, said after the link for a screen reader. */
  name: string;
  /** What it says; "Directions" by default. */
  label?: string;
}

/** "Directions": the World Map with the way to this spot from where you are, as the website's link opens it. */
export default function DirectionsLink({ spot, name, label = MAP_MESSAGES.directions }: DirectionsLinkProps) {
  return <MapLink href={directionsHref(spot)} label={label} name={name} />;
}
