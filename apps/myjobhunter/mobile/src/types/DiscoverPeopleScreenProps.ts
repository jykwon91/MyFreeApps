export interface DiscoverPeopleScreenProps {
  companyId: string;
  /** The posting's title, for the search that finds people in that role. Undefined when the link carries none. */
  roleTitle: string | undefined;
}
