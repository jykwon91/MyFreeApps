import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import TextLink from "./TextLink";
import WowLink from "./WowLink";

interface MapLinkProps {
  /** A World Map link from the shared builders. */
  href: string;
  /** What it shows, for a screen reader: "Show Maximillian Crowe on the map". */
  accessibilityLabel: string;
  /** What it says; "Show on map" by default. */
  label?: string;
}

/** A link that opens the World Map on a place: the website's map links, in the app. */
export default function MapLink({ href, accessibilityLabel, label = WORLD_MAP_COPY.showOnMap }: MapLinkProps) {
  return <WowLink href={href}>{(open) => <TextLink accessibilityLabel={accessibilityLabel} isSmall label={label} onPress={open} />}</WowLink>;
}
