import type { Place } from "./place";

export interface PlaceListPage {
  items: Place[];
  has_more: boolean;
  next_cursor: string | null;
}
