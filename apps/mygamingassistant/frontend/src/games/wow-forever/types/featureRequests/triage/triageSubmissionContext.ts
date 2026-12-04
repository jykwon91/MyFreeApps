import type { ContextActivity } from "@mygamingassistant/api-client/wow/types/featureRequests/contextActivity";
import type { ContextClass } from "@mygamingassistant/api-client/wow/types/featureRequests/contextClass";
import type { ContextExperience } from "@mygamingassistant/api-client/wow/types/featureRequests/contextExperience";
import type { ContextFaction } from "@mygamingassistant/api-client/wow/types/featureRequests/contextFaction";
import type { ContextLevelBand } from "@mygamingassistant/api-client/wow/types/featureRequests/contextLevelBand";
import type { ContextProfession } from "@mygamingassistant/api-client/wow/types/featureRequests/contextProfession";

/** The "about you" answers as the triage API returns them: every key present, null when not given. */
export interface TriageSubmissionContext {
  class_id: ContextClass | null;
  experience: ContextExperience | null;
  level_band: ContextLevelBand | null;
  professions: ContextProfession[];
  activities: ContextActivity[];
  faction: ContextFaction | null;
}
