import { describe, expect, it } from "vitest";
import { filterRaces } from "../wow/lib/races/filterRaces";
import { loadRaces } from "../wow/lib/races/loadRaces";
import { raceRacialSummary } from "../wow/lib/races/raceRacialSummary";
import { DEFAULT_RACE_FILTERS } from "../wow/lib/races/raceFilterParams";
import type { Racial } from "../wow/types/races/racial";
import type { RacialStatus } from "../wow/types/races/racialStatus";

const racial = (name: string, status: RacialStatus): Racial => ({
  key: name, name, kind: "passive", status, icon: 0, variants: [], classicVariants: null, wasName: null, partial: false,
});

describe("a race row's racial summary", () => {
  const racials = [
    racial("Perception", "changed"),
    racial("Sword Specialization", "changed"),
    racial("Will", "new"),
    racial("Spirit", "unchanged"),
    racial("Diplomacy", "removed"),
  ];

  it("counts the racials and what Forever did to them", () => {
    expect(raceRacialSummary({ racials }, DEFAULT_RACE_FILTERS)).toBe("5 racials · 2 changed · 1 new · 1 removed");
  });

  it("leaves out the zeros", () => {
    expect(raceRacialSummary({ racials: [racial("Spirit", "unchanged")] }, DEFAULT_RACE_FILTERS)).toBe("1 racial");
    expect(raceRacialSummary({ racials: [racial("Will", "new")] }, DEFAULT_RACE_FILTERS)).toBe("1 racial · 1 new");
  });

  it("names the matching racials when a racial filter is on", () => {
    expect(raceRacialSummary({ racials: racials.slice(0, 2) }, { ...DEFAULT_RACE_FILTERS, status: "changed" })).toBe(
      "Changed: Perception, Sword Specialization",
    );
    expect(raceRacialSummary({ racials: [racials[3]] }, { ...DEFAULT_RACE_FILTERS, status: "unchanged" })).toBe(
      "Same as Classic: Spirit",
    );
  });

  it("groups by status under 'Only changed'", () => {
    expect(
      raceRacialSummary({ racials: [racials[4], racials[2], racials[0]] }, { ...DEFAULT_RACE_FILTERS, changedOnly: true }),
    ).toBe("Changed: Perception · New: Will · Removed: Diplomacy");
  });

  it("ignores the faction and class filters", () => {
    const filters = { ...DEFAULT_RACE_FILTERS, faction: "horde" as const, classId: "mage" as const };
    expect(raceRacialSummary({ racials }, filters)).toBe(
      "5 racials · 2 changed · 1 new · 1 removed",
    );
  });

  it("reads right for the game data's Orc", async () => {
    const { races } = await loadRaces();
    const orc = filterRaces(races, DEFAULT_RACE_FILTERS).find((r) => r.slug === "orc")!;
    expect(raceRacialSummary(orc, DEFAULT_RACE_FILTERS)).toBe("5 racials · 2 changed · 1 new · 1 removed");
  });
});
