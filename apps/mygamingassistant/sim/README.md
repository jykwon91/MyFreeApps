# MyGamingAssistant sim

Runs [SimForever](https://github.com/Donz-Dev/SimForever), an MIT-licensed WoW
Forever combat simulator by Donz, from a vendored copy of its source.

```bash
cd apps/mygamingassistant/sim
npm ci --ignore-scripts
npm run typecheck && npm test
```

It is a standalone npm package, not a root workspace: the web and phone installs
and images don't include it, and a change here deploys nothing. Whatever first
ships it must add it to that image and drop the `sim/` exclusion in
`ci-mygamingassistant.yml` and `.github/scripts/ci_changes.py`.

## Running a profile

`runCheckedBatch` is the only export that simulates. It throws `ProfileRefusedError` for an unknown
item or slot, an item with a missing input, an item the class can't equip, and a weapon the combat
style would drop. It returns the result with `unmodelled`: the equipped effects the engine leaves
out that could change it (most Use and on-hit lines, and set bonuses that are procs). Show them with
the number. `irrelevant` lists the ones left out because they can't change a fight (run speed,
stealth level, the wearer's resistances...), each with its rule in `src/config/irrelevantEffects.ts`.

## Items

The engine resolves an item id from three layers, the first that has it:

1. its captured items (`vendor/.../data/items/`);
2. `data/clientItems.json`: every level-60 wearable in the Forever client, built by
   `python -m scripts.wow_sim_items.build` in `../backend` (`wow_refresh apply` runs it);
3. nothing: the profile is refused.

A captured item with no stats at all (some tier sets) takes them from the client. An item whose
client row lists a `missing` input (random suffix, unknown weapon damage, a stat with no engine
stat) is not loaded.

An item's set comes from the client. The engine counts the live pieces of each set (an item id once)
and applies each bonus the count reaches: flat stats, school spell power and hit or crit go into the
fight, a proc the engine has (Energize) is switched on, and every other bonus line is listed.

## Enchants

`data/clientEnchants.json` holds every permanent enchant in the client by the name the armory shows,
its effects worded like item lines; the same build writes it. A member's enchant is the engine's
own where `src/config/enchants.ts` names one for that slot, and otherwise the client's of that name.
A name the client gives to enchants that do different things, or to one with no effect, fails the
member.

After the data or the engine changes, `npm test -- -u` rewrites these; read their diff:

| File | What |
|---|---|
| `data/coverage.md` | Refused items and enchants by reason, set bonus counts, irrelevant lines by rule, and the effects the engine doesn't model |
| `data/disagreements.tsv` | Items where the capture (used) and the client differ |
| `data/itemListDifferences.tsv` | Where the website's `items.json` differs from the sim's data |

## Guild member profiles

`buildMemberProfile` turns one member of the backend's
`GET /api/wow/sim-export/members` (bearer `SIM_EXPORT_TOKEN`) into a profile:
the preset of their class and main talent tree supplies rotation, consumables,
raid buffs and encounter; their gear, talents, race and permanent enchants
replace its own. Anything the engine can't represent fails that member with
every reason, because the engine itself ignores what it doesn't know.

Where the reasons come from, and what to add when one shows up:

| Reason | Where |
|---|---|
| item not in the sim's data | the engine's item data |
| no such enchant | the client's enchants, or `src/config/enchants.ts` (exact meaning only) |
| talent data or rank differs | MGA's talent files or the engine's |
| no preset for the spec or weapons | the engine's presets |

Not modelled by the engine, so not caught here: whatever an item's, enchant's or set
bonus's text does beyond what the engine parses. `runCheckedBatch` lists it.

## Vendored code (`vendor/simforever/`)

| Path | What |
|---|---|
| `src/` | Upstream `src/` without the web app (`src/ui/`, `src/main.tsx`) |
| `LICENSE` | Upstream's licence; keep it with the code |
| `VENDORED_SHA` | The upstream commit |
| `patches/` | Every local change to `src/` |

Upstream's tests, tools, docs and agent instruction files are not copied.

It is excluded from the file-size check, CodeQL and the pre-commit hooks, and is
not linted. TypeScript still checks every file that our code imports.

To upgrade, replace `src/` with the same selection at the new commit, apply
`patches/`, update `VENDORED_SHA`, read the diff (it is third-party code: look for
network, filesystem and process access), then update the recorded numbers in
`tests/protWarriorSmoke.test.ts`.
