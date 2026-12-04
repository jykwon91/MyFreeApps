import type { ProfessionSort } from "./professionSort";

/** One entry of a phone's "Sort by" select. */
export interface ProfessionSortChoice<K extends string> {
  id: string;
  label: string;
  sort: ProfessionSort<K>;
}
