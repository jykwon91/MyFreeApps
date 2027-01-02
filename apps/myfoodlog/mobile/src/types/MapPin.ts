import type { ListState } from "@myfoodlog/api-client/types/place/list-state";

/** A saved place that has a position, as the map draws it. */
export interface MapPin {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  listState: ListState | null;
}
