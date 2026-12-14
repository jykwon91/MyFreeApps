import type { DiscoveryPeopleTarget } from "@myjobhunter/api-client/types/discovery/discovery-people-target";

export interface DiscoverPeopleSheetProps {
  target: DiscoveryPeopleTarget;
  onClose: () => void;
}
