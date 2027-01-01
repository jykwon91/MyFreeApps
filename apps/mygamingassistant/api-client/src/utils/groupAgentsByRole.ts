import { ROLE_ORDER } from "../constants/agentRoles";
import type { AgentGroup } from "../types/agentGroup";
import type { Agent } from "../types/game";

/**
 * Bucket agents into role groups in canonical order, alphabetised within each
 * role, dropping empty roles. Agents with an unknown / null role are bucketed
 * last under "Other" so they never silently vanish from the selector.
 */
export function groupAgentsByRole(agents: readonly Agent[]): AgentGroup[] {
  const groups: AgentGroup[] = [];
  const known = new Set<string>(ROLE_ORDER);

  for (const role of ROLE_ORDER) {
    const inRole = agents.filter((a) => a.role === role).sort((a, b) => a.name.localeCompare(b.name));
    if (inRole.length > 0) groups.push({ role, agents: inRole });
  }

  const other = agents.filter((a) => a.role == null || !known.has(a.role)).sort((a, b) => a.name.localeCompare(b.name));
  if (other.length > 0) groups.push({ role: "Other", agents: other });

  return groups;
}
