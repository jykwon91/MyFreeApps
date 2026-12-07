import { CRATE_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/crates/crateSortOptions";
import { sortChoiceId } from "@mygamingassistant/api-client/wow/lib/professionTiers/sortChoiceId";

describe("sortChoiceId", () => {
  it("is '<key>:<direction>', and is the id of the choice that carries that sort", () => {
    expect(sortChoiceId({ key: "perReward", direction: "asc" })).toBe("perReward:asc");
    for (const choice of CRATE_SORT_CHOICES) expect(choice.id).toBe(sortChoiceId(choice.sort));
  });

  it("gives each key both directions", () => {
    expect(CRATE_SORT_CHOICES).toHaveLength(14);
    expect(new Set(CRATE_SORT_CHOICES.map((choice) => choice.id)).size).toBe(14);
  });
});
