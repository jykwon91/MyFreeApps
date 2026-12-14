import type { PeopleFilter } from "@myjobhunter/api-client/types/person/people-filter";

export interface PeopleFilterBarProps {
  options: readonly { value: PeopleFilter; label: string }[];
  value: PeopleFilter;
  onChange: (next: PeopleFilter) => void;
}
