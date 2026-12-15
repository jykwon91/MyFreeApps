# Local patches

Every local change to `../src` is kept here as a patch, so an upgrade can
replace `src` and apply them again.

| Patch | What |
|---|---|
| `0001-client-items.patch` | Puts the Forever client's items under the captured ones, fills captures that have no stats (`../../src/items/`), reads the client's flat stat sentences (melee, ranged and spell-only hit or crit go to those attack tables) and counts a stat once when a capture words it twice |
| `0002-client-enchants-and-sets.patch` | Loads the client's permanent enchants (`../../src/items/clientEnchants.ts`) as engine enchants numbered from 800,000, on the slots the spells applying them can target, their lines parsed like an item's and their weapon damage added to that weapon's base damage; counts worn pieces of each client item set (once per item id, live slots only), applies the bonuses' stats, school spell power and attack-table modifiers, lists the rest as not modelled, and switches on a set proc the engine has (Energize) from the gear |
| `0003-gear-effects.patch` | Adds `+N Weapon Damage` on any item to the base damage of every weapon worn with it; builds the worn gear's effects (`../../src/effects/gearEffectsFor.ts`) into each fight's player as reactions, cast reactions and opening auras; and lets a Hunter's melee weave run on the client's "Increases movement speed by 8%." boot enchant as on Minor Speed |
| `0004-rolled-items.patch` | Exports the raw item shape and `addRolledItem`, which builds a random-suffix item read from a member's armory (`../../src/items/rolledItems.ts`) and adds it to `ITEMS_BY_ID` under its own content-derived id |
| `0005-player-additions.patch` | Lets an encounter built on `trainingDummyEncounter` add to its player (`PlayerAdditions`): the assumed healer and revive whatever the target does, and more reactions built per fight. The sim's resistance fights (`../../src/resist/`) use it |

To add one, edit `../src`, then from the repo root:

```bash
git diff --relative=apps/mygamingassistant/sim/vendor/simforever \
  -- apps/mygamingassistant/sim/vendor/simforever/src \
  > apps/mygamingassistant/sim/vendor/simforever/patches/0001-short-name.patch
```

Commit the patch and the edited source together. Number patches in the order
they apply (`git apply --directory=apps/mygamingassistant/sim/vendor/simforever <patch>`).
