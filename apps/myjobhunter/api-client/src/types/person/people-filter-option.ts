import type { PeopleFilter } from "./people-filter";

/** One choice in the People filters: what it shows, and its label with how many people that is. */
export interface PeopleFilterOption {
  value: PeopleFilter;
  label: string;
}
