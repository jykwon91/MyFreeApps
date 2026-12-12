import { describe, expect, it } from "vitest";
import { HERBALISM_NODES, HERBALISM_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/gathering/herbalism";
import { MINING_NODES, MINING_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/gathering/mining";
import { currentBandIndex } from "@mygamingassistant/api-client/wow/gathering/routeBand";

const guides = [
  ["herbalism", HERBALISM_NODES, HERBALISM_ROUTE],
  ["mining", MINING_NODES, MINING_ROUTE],
] as const;

describe.each(guides)("the %s route's bands", (_name, nodes, route) => {
  const bands = route.flatMap((step) => (step.kind === "craft" ? [step] : []));

  it("name only real nodes, every band at least one", () => {
    const known = new Set(nodes.map((n) => n.node));
    for (const band of bands) {
      expect(band.gather?.length).toBeGreaterThan(0);
      for (const name of band.gather ?? []) expect(known).toContain(name);
    }
  });

  it("leave no common node out", () => {
    const gathered = new Set(bands.flatMap((band) => band.gather ?? []));
    expect(nodes.filter((n) => !n.rare && !gathered.has(n.node)).map((n) => n.node)).toEqual([]);
  });
});

describe("the band you're in", () => {
  const at = (skill: number | null) => HERBALISM_ROUTE[currentBandIndex(HERBALISM_ROUTE, skill)].skill;

  it("is the first that ends above your skill, and the last once you're done", () => {
    expect([at(null), at(69), at(70), at(300)]).toEqual(["1–70", "1–70", "70–115", "270–300"]);
  });
});
