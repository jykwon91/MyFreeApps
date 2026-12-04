import type { ContextActivity } from "./contextActivity";
import type { ContextClass } from "./contextClass";
import type { ContextExperience } from "./contextExperience";
import type { ContextFaction } from "./contextFaction";
import type { ContextLevelBand } from "./contextLevelBand";
import type { ContextProfession } from "./contextProfession";

/** The optional "about you" answers sent with an idea. Every field may be left out. */
export interface SubmissionContext {
  class_id?: ContextClass;
  experience?: ContextExperience;
  level_band?: ContextLevelBand;
  professions?: ContextProfession[];
  activities?: ContextActivity[];
  faction?: ContextFaction;
}
