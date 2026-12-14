import type { PersonStatus } from "./person-status";

/** What the People page shows: everyone due for a follow-up, or everyone at one status. */
export type PeopleFilter = "due" | PersonStatus;
