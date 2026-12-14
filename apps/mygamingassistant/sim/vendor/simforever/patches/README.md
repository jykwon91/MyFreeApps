# Local patches

Every local change to `../src` is kept here as a patch, so an upgrade can
replace `src` and apply them again.

| Patch | What |
|---|---|
| `0001-client-items.patch` | Puts the Forever client's items under the captured ones, fills captures that have no stats (`../../src/items/`), reads the client's flat stat sentences (melee, ranged and spell-only hit or crit go to those attack tables) and counts a stat once when a capture words it twice |

To add one, edit `../src`, then from the repo root:

```bash
git diff --relative=apps/mygamingassistant/sim/vendor/simforever \
  -- apps/mygamingassistant/sim/vendor/simforever/src \
  > apps/mygamingassistant/sim/vendor/simforever/patches/0001-short-name.patch
```

Commit the patch and the edited source together. Number patches in the order
they apply (`git apply --directory=apps/mygamingassistant/sim/vendor/simforever <patch>`).
