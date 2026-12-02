import { ASCENT, MIRAGE } from "../test-support/gameFixtures";
import type { MapBoardFilters } from "../src/types/MapBoardFilters";
import { noLineupsMessage } from "../src/utils/lineupLabels";
import { activeFilterCount, hasActiveFilter, knownFilters, NO_FILTERS, toggleAgent, toggleUtility, toggleZone, withoutSheetFilters } from "../src/utils/mapFilters";

const on: MapBoardFilters = { side: "side_b", agent: "sova", utilities: ["recon-bolt"], zone: "a-site" };

describe("map filters", () => {
  it("counts the filters in the sheet, not the side switch", () => {
    expect(activeFilterCount(on)).toBe(3);
    expect(activeFilterCount({ ...NO_FILTERS, side: "side_a" })).toBe(0);
    expect(hasActiveFilter({ ...NO_FILTERS, side: "side_a" })).toBe(true);
    expect(hasActiveFilter(NO_FILTERS)).toBe(false);
  });

  it("clears the sheet's filters and keeps the side", () => {
    expect(withoutSheetFilters(on)).toEqual({ ...NO_FILTERS, side: "side_b" });
  });

  it("drops the abilities when the agent changes or is cleared", () => {
    expect(toggleAgent(on, "killjoy")).toMatchObject({ agent: "killjoy", utilities: [] });
    expect(toggleAgent(on, "sova")).toMatchObject({ agent: "", utilities: [] });
  });

  it("toggles a utility and a zone", () => {
    expect(toggleUtility(on, "shock-bolt").utilities).toEqual(["recon-bolt", "shock-bolt"]);
    expect(toggleUtility(on, "recon-bolt").utilities).toEqual([]);
    expect(toggleZone(on, "mid").zone).toBe("mid");
    expect(toggleZone(on, "a-site").zone).toBeNull();
  });
});

describe("noLineupsMessage", () => {
  const utilities = [{ value: "smoke", label: "Smoke" }];
  const labels = { side_a_label: "T", side_b_label: "CT" };

  it("says the map has none yet when nothing is filtered", () => {
    expect(noLineupsMessage("Mirage", NO_FILTERS, utilities, labels)).toBe("No lineups on Mirage yet.");
  });

  it("names the side, utility and area that were asked for", () => {
    const filters: MapBoardFilters = { side: "side_b", agent: "", utilities: ["smoke"], zone: "mid" };
    expect(noLineupsMessage("Mirage", filters, utilities, labels, "Mid")).toBe("No Smoke CT lineups in Mid.");
  });

  it("does not claim the map is empty when only an agent is filtered", () => {
    expect(noLineupsMessage("Ascent", { ...NO_FILTERS, agent: "killjoy" }, [], labels)).toBe("No lineups match these filters.");
  });
});

describe("knownFilters", () => {
  it("keeps what the map has", () => {
    const filters: MapBoardFilters = { side: "side_a", agent: "sova", utilities: ["recon-bolt"], zone: null };
    expect(knownFilters(filters, ASCENT)).toEqual(filters);
  });

  it("drops an agent, utilities and zone the map lacks, and keeps the side", () => {
    const filters: MapBoardFilters = { side: "side_b", agent: "sova", utilities: ["flash", "bogus"], zone: "nowhere" };
    expect(knownFilters(filters, MIRAGE)).toEqual({ side: "side_b", agent: "", utilities: ["flash"], zone: null });
  });
});
