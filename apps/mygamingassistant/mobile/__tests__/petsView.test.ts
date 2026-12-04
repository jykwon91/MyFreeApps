import { petsView } from "../src/utils/petsView";

describe("which Hunter pets list the address asks for", () => {
  it.each([
    ["", "families"],
    ["view=beasts", "beasts"],
    ["view=families&family=cat&q=bear", "families"],
    ["view=abilities&q=bear", "abilities"],
    ["q=bear", "beasts"],
    ["q=bear&family=cat", "beasts"],
    ["q=%20%20", "families"],
    ["family=cat", "abilities"],
    ["view=nonsense&family=cat", "abilities"],
    ["sort=zone", "families"],
  ])("%j shows %s", (query, view) => {
    expect(petsView(new URLSearchParams(query))).toBe(view);
  });
});
