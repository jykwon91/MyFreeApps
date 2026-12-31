import { EmptyState } from "@platform/mobile";
import { PLACES_COPY } from "../../constants/places";

/** The second tab. Empty until places exist. */
export default function PlacesScreen() {
  return <EmptyState body={PLACES_COPY.body} heading={PLACES_COPY.heading} />;
}
