import type { Agent } from "./game";

/** The agents of one role, as the agent picker lists them. */
export interface AgentGroup {
  role: string;
  agents: Agent[];
}
