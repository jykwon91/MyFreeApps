import type { PeopleFilter } from "@myjobhunter/api-client/types/person/people-filter";
import type { PeopleFilterOption } from "@myjobhunter/api-client/types/person/people-filter-option";

export interface PeopleFilterBarProps {
  options: readonly PeopleFilterOption[];
  value: PeopleFilter;
  onChange: (next: PeopleFilter) => void;
}
