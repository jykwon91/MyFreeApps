import { WRIT_LOCATION_UNKNOWN } from "@mygamingassistant/api-client/wow/data/professions/writs/writParams";
import { writViewFromParams } from "@mygamingassistant/api-client/wow/lib/writs/writViewParams";
import { knownLocations } from "@mygamingassistant/api-client/wow/lib/writs/writFacets";
import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import { phoneWritFilters, withoutWritFilter, writFilterChips } from "../src/utils/phoneWritFilters";
import { WRITS_WITH_ZONES } from "../test-support/wowWritFixtures";

const NONE: WritFilters = { tier: null, location: null, dealsOnly: false, query: "" };
const NO_ZONES = knownLocations({});
const ZONES = knownLocations(WRITS_WITH_ZONES.turnIns);

describe("the one rule the Writs list, chips and count read", () => {
  it("drops a link's ?loc= while no zone is known, so it is never applied, shown or counted", () => {
    const fromLink = writViewFromParams(new URLSearchParams("loc=unknown&deals=1&tier=expert"), NO_ZONES).filters;
    expect(fromLink.location).toBe(WRIT_LOCATION_UNKNOWN);
    expect(phoneWritFilters(fromLink, NO_ZONES)).toEqual({ ...fromLink, location: null });
    expect(writFilterChips(fromLink, NO_ZONES).map((chip) => chip.kind)).toEqual(["deals"]);
  });

  it("keeps it once a zone is known, with the zone's name or 'Not known yet' on its chip", () => {
    expect(writFilterChips({ ...NONE, location: "Ironforge" }, ZONES)).toEqual([{ kind: "location", value: "Ironforge", label: "Ironforge" }]);
    expect(writFilterChips({ ...NONE, location: WRIT_LOCATION_UNKNOWN }, ZONES)[0].label).toBe("Not known yet");
  });

  it("counts the tier as the main switch, not a chip, and each chip removes only its own filter", () => {
    const chips = writFilterChips({ ...NONE, tier: "expert", dealsOnly: true, location: "Ironforge" }, ZONES);
    expect(chips.map((chip) => chip.kind)).toEqual(["deals", "location"]);
    expect(withoutWritFilter(chips[0])).toEqual({ dealsOnly: false });
    expect(withoutWritFilter(chips[1])).toEqual({ location: null });
  });
});
