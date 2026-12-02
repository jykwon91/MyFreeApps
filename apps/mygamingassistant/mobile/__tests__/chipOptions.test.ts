import { ASCENT, KILLJOY, MIRAGE, SOVA, LINEUPS, VALORANT_LINEUPS } from "../test-support/gameFixtures";
import { activeFilterChips, boardChipOptions } from "../src/utils/chipOptions";
import { NO_FILTERS } from "../src/utils/mapFilters";

describe("boardChipOptions", () => {
  it("builds the zone chips from the lineups loaded, with their counts", () => {
    const options = boardChipOptions(MIRAGE, LINEUPS, NO_FILTERS, false);
    expect(options.zones).toEqual([
      { value: "a-site", label: "A Site (2)" },
      { value: "mid", label: "Mid (1)" },
    ]);
    expect(options.agents).toEqual([]);
  });

  it("builds no chips before any lineups have loaded", () => {
    expect(boardChipOptions(MIRAGE, undefined, NO_FILTERS, false).zones).toEqual([]);
  });

  it("keeps a selected zone, utility and agent as a chip even when the last answer had none of it", () => {
    const filters = { ...NO_FILTERS, zone: "b-site", utilities: ["nanoswarm"], agent: "killjoy" };
    const options = boardChipOptions(ASCENT, VALORANT_LINEUPS.slice(0, 1), filters, true);
    expect(options.zones).toContainEqual({ value: "b-site", label: "b-site (0)" });
    expect(options.utilities.map((option) => option.value)).toContain("nanoswarm");
    expect(options.agents.map((option) => option.value)).toContain("killjoy");
  });

  it("offers only the agents that have a lineup, and only their own abilities once one is picked", () => {
    const all = boardChipOptions(ASCENT, VALORANT_LINEUPS, NO_FILTERS, true);
    expect(all.agents.map((option) => option.label).sort()).toEqual([KILLJOY.name, SOVA.name]);
    const sova = boardChipOptions(ASCENT, VALORANT_LINEUPS, { ...NO_FILTERS, agent: "sova" }, true);
    expect(sova.utilities.map((option) => option.value).sort()).toEqual(["recon-bolt", "shock-bolt"]);
  });

  it("lists the filters that are on, as chips to remove", () => {
    const filters = { ...NO_FILTERS, utilities: ["flash"], zone: "mid" };
    const chips = activeFilterChips(filters, boardChipOptions(MIRAGE, LINEUPS, filters, false), "Mid");
    expect(chips.map((chip) => `${chip.kind}:${chip.label}`)).toEqual(["utility:Flash", "zone:Mid"]);
  });
});
