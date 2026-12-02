import type { Agent } from "./game";

/** A utility as a lineup carries it (`agent`) or as a map's catalog does (`agent_slug`); either marks an agent's ability. */
export interface LabelledUtility {
  slug: string;
  name: string;
  agent?: Agent | null;
  agent_slug?: string | null;
}
