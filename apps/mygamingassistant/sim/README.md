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
out (every set bonus, and most Use and on-hit lines). Show them with the number.

## Planning the guild's upgrades

For each member: a baseline, then one job per crafted item and enchant the guild
knows how to make, in every slot it fits. The two best per slot are kept.

It reads two files you download yourself and makes no network calls:

| Option | File |
|---|---|
| `--export` | the response of `GET /api/wow/sim-export/members` |
| `--guild` | the response of `GET /api/wow/guilds/{slug}/help` (who knows which recipe) |

```bash
npm run plan -- --export members.json --guild help.json --out ~/sim-runs/this-week
```

`--member <slug>` plans one person; `--workers <n>` sets the threads (default: one
per core, less one). Keep the files and `--out` outside this repository: they hold
guild members' names and gear (the runner refuses an `--out` inside it). It writes
`results.json` and a `cache/` folder; a second run only simulates what changed
(profile, candidate, engine commit, package version, item data or our code).

Each candidate runs the same seeds as the baseline, so iterations pair up: 3000,
carried on to 10000 when the 95% interval of the difference straddles the 0.5%
threshold.

| Role | Judged on |
|---|---|
| DPS | damage per second |
| Healer | healing per second, in the tank healing fight and in the raid healing fight |
| Tank | survival (deaths; damage taken when deaths don't differ) and threat, equally |

`upgrade`: the whole 95% interval of one judged number is better and by at least
0.5%, and none is that much worse. `trade_off`: one is better and another worse;
both numbers are in the result. `not_upgrade`: everything else.

Every result carries `notCounted` (effects on the new and old item that the engine
leaves out, and assumptions such as a carried-over enchant); each member carries
the same for what they wear, and the run lists craftables it couldn't simulate.
An enchant is only offered when the engine has one that does exactly the same
(`src/config/craftedEnchants.ts`).

### How long it takes

One job on one thread (Windows PC, 16 cores / 32 threads): about 5 s for a DPS,
3.5 s for a tank and 6.5 s per healer fight at 3000 iterations; carrying one on to
10000 takes about 14 s more. With 16 threads busy each job takes about twice as
long, and 16 threads finished 121 jobs as fast as 31 did (about 100 s).

## Items

The engine resolves an item id from three layers, the first that has it:

1. its captured items (`vendor/.../data/items/`);
2. `data/clientItems.json`: every level-60 wearable in the Forever client, built by
   `python -m scripts.wow_sim_items.build` in `../backend` (`wow_refresh apply` runs it);
3. nothing: the profile is refused.

A captured item with no stats at all (some tier sets) takes them from the client. An item whose
client row lists a `missing` input (random suffix, unknown weapon damage, a stat with no engine
stat) is not loaded.

After the data or the engine changes, `npm test -- -u` rewrites these; read their diff:

| File | What |
|---|---|
| `data/coverage.md` | Refused items by reason, and the effects the engine doesn't model |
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
| no such enchant | `src/config/enchants.ts` (exact meaning only) |
| talent data or rank differs | MGA's talent files or the engine's |
| no preset for the spec or weapons | the engine's presets |

Not modelled by the engine, so not caught here: item set bonuses, and whatever an
item's "Use:" or "Equip:" text does beyond what the engine's item data holds.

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
