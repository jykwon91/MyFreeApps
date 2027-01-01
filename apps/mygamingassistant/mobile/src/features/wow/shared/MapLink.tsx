import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import TextLink from "./TextLink";
import WowLink from "./WowLink";

interface MapLinkProps {
  /** A World Map link from the shared builders. */
  href: string;
  /** What it shows, added after the label for a screen reader: "Show on map: Maximillian Crowe". */
  name?: string;
  /** What it says; "Show on map" by default. */
  label?: string;
  /** What a screen reader says in place of "<label>: <name>", for a link that has its own wording. It must start with the label. */
  spokenLabel?: string;
}

/** A link that opens the World Map on a place: the website's map links, in the app. Its spoken name starts with what it says. */
export default function MapLink({ href, name, label = WORLD_MAP_COPY.showOnMap, spokenLabel }: MapLinkProps) {
  const spoken = spokenLabel ?? (name ? MAP_MESSAGES.showOnMapLabel(name, label) : label);
  return <WowLink href={href}>{(open) => <TextLink accessibilityLabel={spoken} isSmall label={label} onPress={open} />}</WowLink>;
}
