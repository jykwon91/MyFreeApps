import { describe, expect, it } from "vitest";
import { familyOwnAbilities } from "../wow/lib/hunterPets/familyOwnAbilities";
import { loadHunterPets } from "../wow/lib/hunterPets/loadHunterPets";
import type { HunterFamily } from "../wow/types/hunterPets/hunterFamily";
import type { PetAbility } from "../wow/types/hunterPets/petAbility";

const family = (id: number): HunterFamily => ({ id, slug: `f${id}`, name: `F${id}`, icon: 0, diet: [], damage: 0, armor: 0, health: 0, isNew: false });
const ability = (name: string, familyIds: number[]): PetAbility => ({ slug: name, name, icon: 0, isNew: false, familyIds, ranks: [] });

describe("a pet family's own abilities", () => {
  const families = [family(1), family(2), family(3)];
  const abilities = [ability("Growl", [1, 2, 3]), ability("Bite", [1, 2]), ability("Prowl", [1]), ability("Dive", [3])];

  it("leaves out what every family learns and what this one doesn't", () => {
    expect(familyOwnAbilities(1, abilities, families).map((a) => a.name)).toEqual(["Bite", "Prowl"]);
    expect(familyOwnAbilities(3, abilities, families).map((a) => a.name)).toEqual(["Dive"]);
  });

  it("finds the cat's Prowl in the game data", async () => {
    const data = await loadHunterPets();
    const cat = data.families.find((f) => f.slug === "cat")!;
    const own = familyOwnAbilities(cat.id, data.abilities, data.families).map((a) => a.name);
    expect(own).toContain("Prowl");
    expect(own).not.toContain("Growl");
  });
});
