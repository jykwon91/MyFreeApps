import type { DiscoveryPeopleTarget } from "@myjobhunter/api-client/types/discovery/discovery-people-target";

export interface DiscoverPeopleDrawerProps {
  /** Null while closed. */
  target: DiscoveryPeopleTarget | null;
  onClose: () => void;
}
