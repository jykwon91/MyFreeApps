import { describe, expect, it } from "vitest";
import { lineupExtraTitle, packageSideLabel, sideLabel, utilityLabel } from "../utils/lineupLabels";
import { agentRead, makeLineup, zoneRead } from "../testSupport/lineupFixtures";

describe("sideLabel", () => {
  it("uses the game's own names for the sides", () => {
    const labels = { side_a_label: "Atk", side_b_label: "Def" };
    expect(sideLabel("side_a", labels)).toBe("Atk");
    expect(sideLabel("side_b", labels)).toBe("Def");
  });

  it("falls back to T and CT, and Both for anything else", () => {
    expect(sideLabel("side_a")).toBe("T");
    expect(sideLabel("side_b", { side_b_label: null })).toBe("CT");
    expect(sideLabel("any")).toBe("Both");
    expect(sideLabel(null)).toBe("Both");
    expect(sideLabel("bogus")).toBe("Both");
  });
});

describe("packageSideLabel", () => {
  it("names a package for either side Both sides, and the others as the game does", () => {
    const labels = { side_a_label: "Atk", side_b_label: "Def" };
    expect(packageSideLabel("any", labels)).toBe("Both sides");
    expect(packageSideLabel("side_a", labels)).toBe("Atk");
    expect(packageSideLabel("side_b", labels)).toBe("Def");
    expect(packageSideLabel("side_b")).toBe("CT");
  });
});

describe("utilityLabel", () => {
  it("gives a grenade its short name", () => {
    expect(utilityLabel({ slug: "grenade", name: "High Explosive Grenade" })).toBe("HE");
  });

  it("keeps the server's name for a Valorant ability", () => {
    expect(utilityLabel({ slug: "recon", name: "Recon Bolt", agent: agentRead("sova", "Initiator") })).toBe("Recon Bolt");
  });

  it("keeps the server's name for a map's catalog entry that names an agent", () => {
    expect(utilityLabel({ slug: "shock", name: "Shock Bolt", agent_slug: "sova" })).toBe("Shock Bolt");
  });

  it("keeps the server's name for a utility with no short name", () => {
    expect(utilityLabel({ slug: "decoy", name: "Decoy Grenade" })).toBe("Decoy Grenade");
  });

  it("names a lineup with no utility generically", () => {
    expect(utilityLabel(null)).toBe("Utility");
  });
});

describe("lineupExtraTitle", () => {
  const base = { target_zone: zoneRead("A Site"), stand_zone: zoneRead("Ramp") };

  it("is the title when it says more than the zones", () => {
    expect(lineupExtraTitle(makeLineup({ id: "1", title: "Two-step jump", ...base }))).toBe("Two-step jump");
  });

  it("is null when the title restates a zone, in any case", () => {
    expect(lineupExtraTitle(makeLineup({ id: "1", title: "a site smoke", ...base }))).toBeNull();
    expect(lineupExtraTitle(makeLineup({ id: "1", title: "From RAMP", ...base }))).toBeNull();
  });

  it("is null for an empty title", () => {
    expect(lineupExtraTitle(makeLineup({ id: "1", title: "", ...base }))).toBeNull();
  });
});
