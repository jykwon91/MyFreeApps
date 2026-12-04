import type { FeatureArea } from "./featureArea";
import type { FeatureSort } from "./featureSort";
import type { PublicStoryStatus } from "./publicStoryStatus";

/** What the board asks for. An empty `statuses` means every public status. */
export interface FeatureRequestListArgs {
  statuses: readonly PublicStoryStatus[];
  area: FeatureArea | null;
  sort: FeatureSort;
  clientId: string;
}
