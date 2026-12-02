import { describe, expect, it } from "vitest";
import type { MapDetail, UtilityType } from "../types/game";
import { filterByAgent, filterByZone, presentAgents, utilityOptions } from "../utils/lineupFilters";
import { agentRead, makeLineup, utilityTypeRead, zoneRead } from "../testSupport/lineupFixtures";

function utility(slug: string, name: string, agentSlug: string | null = null): UtilityType {
  return { id: `u-${slug}`, slug, name, agent_slug: agentSlug, placement: "thrown" };
}

const SOVA = agentRead("sova", "Initiator", "Sova");
const JETT = agentRead("jett", "Duelist", "Jett");
const BREACH = agentRead("breach", "Initiator", "Breach");

describe("presentAgents", () => {
  const lineups = [
    makeLineup({ id: "1", utility_type: utilityTypeRead("recon", { agent: SOVA }) }),
    makeLineup({ id: "2", utility_type: utilityTypeRead("updraft", { agent: JETT }) }),
    makeLineup({ id: "3", utility_type: utilityTypeRead("smoke") }),
  ];

  it("keeps only the agents that own a loaded lineup, duelists before initiators", () => {
    expect(presentAgents([SOVA, JETT, BREACH], lineups).map((agent) => agent.slug)).toEqual(["jett", "sova"]);
  });

  it("is empty when no lineup belongs to an agent", () => {
    expect(presentAgents([SOVA], [lineups[2]])).toEqual([]);
  });

  it("orders an agent with no role last, and by name within a role", () => {
    const rogue = agentRead("rogue", null, "Rogue");
    const owned = [SOVA, BREACH, rogue].map((agent) => makeLineup({ id: agent.slug, utility_type: utilityTypeRead("x", { agent }) }));
    expect(presentAgents([rogue, SOVA, BREACH], owned).map((agent) => agent.slug)).toEqual(["breach", "sova", "rogue"]);
  });
});

describe("utilityOptions", () => {
  const detail: Pick<MapDetail, "utility_types" | "present_utility_type_slugs"> = {
    utility_types: [utility("flash", "Flashbang"), utility("grenade", "HE Grenade"), utility("smoke", "Smoke Grenade"), utility("decoy", "Decoy"), utility("recon", "Recon Bolt", "sova"), utility("updraft", "Updraft", "jett")],
    present_utility_type_slugs: ["grenade", "smoke", "flash"],
  };

  it("lists only what the map has, in board order, with short names", () => {
    expect(utilityOptions(detail, false, "")).toEqual([
      { value: "smoke", label: "Smoke" },
      { value: "flash", label: "Flash" },
      { value: "grenade", label: "HE" },
    ]);
  });

  it("lists nothing for Valorant until an agent is picked", () => {
    expect(utilityOptions(detail, true, "")).toEqual([]);
  });

  it("lists the picked Valorant agent's abilities by the server's name", () => {
    expect(utilityOptions(detail, true, "sova")).toEqual([{ value: "recon", label: "Recon Bolt" }]);
  });

  it("does not change the detail it is given", () => {
    const before = detail.utility_types.map((each) => each.slug);
    utilityOptions(detail, false, "");
    expect(detail.utility_types.map((each) => each.slug)).toEqual(before);
  });
});

describe("filterByAgent and filterByZone", () => {
  const sova = makeLineup({ id: "s", utility_type: utilityTypeRead("recon", { agent: SOVA }), target_zone: zoneRead("A Site") });
  const jett = makeLineup({ id: "j", utility_type: utilityTypeRead("updraft", { agent: JETT }), target_zone: zoneRead("B Site") });
  const noZone = makeLineup({ id: "n" });

  it("narrows to an agent in Valorant", () => {
    expect(filterByAgent([sova, jett], "jett", true)).toEqual([jett]);
  });

  it("ignores the agent outside Valorant or when none is picked", () => {
    expect(filterByAgent([sova, jett], "jett", false)).toHaveLength(2);
    expect(filterByAgent([sova, jett], "", true)).toHaveLength(2);
  });

  it("narrows to a zone, and a lineup with no zone never matches", () => {
    expect(filterByZone([sova, jett, noZone], "a-site")).toEqual([sova]);
    expect(filterByZone([sova, noZone], null)).toHaveLength(2);
  });
});
