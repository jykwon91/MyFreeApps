import type { SearchHit } from "./search-hit";

export interface SearchPage {
  items: SearchHit[];
  has_more: boolean;
  next_cursor: string | null;
}
