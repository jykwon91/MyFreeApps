import { OUTBOX_COPY } from "../constants/outbox";
import { PLACES_COPY } from "../constants/places";

/** What to call a place while its name is on its way: the name a waiting visit carries, the server's, or a stand-in. */
export function placeLabel(queuedName: string | null, serverName: string | undefined, isLoading: boolean): string {
  if (queuedName !== null) return queuedName;
  if (serverName !== undefined) return serverName;
  return isLoading ? PLACES_COPY.placeLoading : OUTBOX_COPY.unnamedPlace;
}
