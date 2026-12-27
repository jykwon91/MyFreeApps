export interface DiscoverPeopleScreenProps {
  companyId: string;
  /** Null when the link carries no name. */
  companyName: string | null;
  /** The posting's title, for the search that finds people in that role. Undefined when the link carries none. */
  roleTitle: string | undefined;
}
