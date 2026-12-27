import { describe, expect, it } from "vitest";
import type { Agent } from "../types/game";
import { groupAgentsByRole } from "../utils/groupAgentsByRole";

function agent(name: string, role: string | null): Agent {
  return { id: name, slug: name.toLowerCase(), name, role };
}

describe("groupAgentsByRole", () => {
  it("lists roles in Valorant's order and the agents of each by name, leaving out empty roles", () => {
    const groups = groupAgentsByRole([agent("Viper", "Controller"), agent("Sova", "Initiator"), agent("Jett", "Duelist"), agent("Breach", "Initiator")]);
    expect(groups.map((group) => [group.role, group.agents.map((each) => each.name)])).toEqual([
      ["Duelist", ["Jett"]],
      ["Initiator", ["Breach", "Sova"]],
      ["Controller", ["Viper"]],
    ]);
  });

  it("puts an agent with no role, or a role it doesn't know, last under Other so it never vanishes", () => {
    const groups = groupAgentsByRole([agent("Zed", null), agent("Jett", "Duelist"), agent("Ace", "Brand new role")]);
    expect(groups.map((group) => group.role)).toEqual(["Duelist", "Other"]);
    expect(groups[1].agents.map((each) => each.name)).toEqual(["Ace", "Zed"]);
  });

  it("is empty with no agents", () => {
    expect(groupAgentsByRole([])).toEqual([]);
  });
});
