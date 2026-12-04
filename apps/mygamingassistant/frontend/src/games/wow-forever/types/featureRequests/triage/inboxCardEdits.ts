import type { FeatureArea } from "@mygamingassistant/api-client/wow/types/featureRequests/featureArea";

/** The private row on an inbox card, sent with Approve. */
export interface InboxCardEdits {
  priority: number | null;
  area: FeatureArea;
}
