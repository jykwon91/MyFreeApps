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
style would drop. It returns the result with `unmodelled`: the equipped effects it leaves out that
could change it. Show them with the number. `irrelevant` lists the ones left out because they can't
change a fight (run speed, stealth level, the wearer's resistances...), each with its rule in
`src/config/irrelevantEffects.ts`.

The engine parses stats; `src/effects/gearEffectRules.ts` models the rest by wording, one rule per
kind of line (`src/effects/gear/`): procs on hit, when struck, on a block and on spellcasts; Use
effects, used on their cooldown; health regeneration; changes to named class abilities; and `+N
Weapon Damage`. `gearEffectsFor` builds them fresh for each fight, so their rolls come from the
fight's seed. A rule whose rate no client text states takes it from `src/config/procRates.ts`, each
with its source, and a bonus against a creature type or in a kind of area never applies to the
default raid boss (`src/config/defaultTarget.ts`). Either way the result's `assumed` lists the line
and what was taken for granted: show it with the number, as with `unmodelled`.

## Planning the guild's upgrades

For each member: a baseline, then one job per crafted item and enchant the guild
knows how to make, in every slot it fits. The two best per slot are kept.

Its inputs are either two files you download yourself (no network calls), or
`--api` (below):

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

Every result carries `notCounted` (effects on the new and old item that the sim
leaves out, those it models on an assumption, and assumptions such as a carried-over
enchant); each member carries the same for what they wear, plus the craftables it
couldn't simulate that could go in one of their slots (`crafts`), which the website
names as not compared.
An enchanting recipe puts on the engine's enchant `src/config/craftedEnchants.ts`
lists for it, or else the client enchant its spell applies; it is only offered when
the sim models all of that enchant (a line an irrelevance rule matches, or a gear effect rule models, aside).

### Resistance fights

The usual ranking leaves resistance out (it can't change the default boss fight).
Each school with a raid fight that stacks it gets a fight of its own, judged
apart: fire (Ragnaros), nature (Princess Huhuran) and frost (Sapphiron). The
fights, every spell's damage and timing with its source, what they assume and why
shadow and arcane are left out are in
`../api-client/src/wow/data/guild/resistFights.json`, which the website shows as
they are. `src/resist/resistEncounter.ts` adds the boss's spells to the training
dummy fight through the engine's `PlayerAdditions` (`vendor/.../patches/0005`):
an assumed healer and revive, as in the tank fight, so every member's survival
can be measured.

Only crafts that raise the member's resistance to the school are tried, and a school with none isn't run. A fight's boss spells are part of its jobs' cache keys, so changing one in the JSON redoes that fight. A DPS is
judged on survival and DPS, a tank on survival and threat, and a healer on
survival and on its two healing fights, all in the resistance fight's numbers
(`judge.ts`); the verdicts are the same as above, so a tank's survival gain that
costs threat is a trade-off. Each result carries the resistance it gives
(`resistance`), and the baseline the member's worn resistance.

### Fetching and uploading

```bash
SIM_EXPORT_TOKEN=... npm run plan -- --api https://<site>/api --upload --out ~/sim-runs/upload
```

`--api` fetches the members from `GET /wow/sim-export/members` and who knows
which recipe from the public `GET /wow/guilds/{guild_slug}/help` (the slug comes
from the export). The token is read from the environment only, sent over https
(http only to this machine) and never through a redirect. Without `--upload` it
writes `results.json` as above.

With `--upload` nothing but the job cache is written. Every candidate is posted,
one member at a time, and the website ranks them: `GET /wow/guilds/{slug}/sim`
serves every upgrade and trade-off per slot. Only numbers the website doesn't hold
(`GET /wow/sim-export/cache`) are simulated. A cache key covers the member's
profile, the change, the engine, the item data, our code and the iteration counts.

The log holds counts, timings and error codes, never a member's name or gear. A
member who changed gear during the run (`stale_sheet`) is counted and left for
the next one. Any other refused post counts as failed and the exit code is 1. A
malformed one (HTTP 422) is logged with where and what each error was
(`plan.results.12.crafters: too_long`), never its message or input, which quote the post.

A result is one per slot, focus and candidate: an item by its id, an enchant by its
recipe's spell, since two recipes can put on the same enchant. CI checks the posts for
every preset, in a made-up guild that knows every recipe, against the API's own schema
(`tests/contract/`), so a limit or rule the runner breaks fails there and not in the weekly run.

### The weekly run

`.github/workflows/sim-mygamingassistant.yml` runs the command above against
production every Tuesday (07:17 UTC) and on demand (`gh workflow run sim-mygamingassistant.yml`),
split over 8 jobs with `--shard <index>/<count>`, which deals the members out in
slug order. It does nothing until the `SIM_EXPORT_TOKEN` repository secret holds
the same value as the server's `backend/.env.docker`.

A run that redoes everything (first run, or after a change to the engine, the
item data or `src/`) takes hours; otherwise only what changed is simulated.
Each member is posted as they finish, so a job that stops part way keeps the
members it posted. To follow a gear change or a new level 60 sooner, run it by hand.

### How long it takes

One job on one thread (Windows PC, 16 cores / 32 threads): about 5 s for a DPS,
3.5 s for a tank and 6.5 s per healer fight at 3000 iterations; carrying one on to
10000 takes about 14 s more. With 16 threads busy each job takes about twice as
long, and 16 threads finished 121 jobs as fast as 31 did (about 100 s).

The resistance fights cost about as much per job as the default fight (one thread,
3000 iterations: 4 to 5 s for an Arms warrior, 6.5 to 7 s for a Protection
warrior, 3.5 to 4.5 s for a Holy priest) and add about 18% more jobs: a guild
knowing every recipe has 169 resistance candidates for a DPS against 957 for the
usual ranking. Measured at a tenth of the iterations, a full redo adds about 18
thread-minutes per DPS and about 55 per tank (survival is noisy, so more of a
tank's jobs are carried on to 10000); healers' healing fights are shared with
the usual ranking's. In a run with nothing changed it adds nothing.

## Items

The engine resolves an item id from three layers, the first that has it:

1. its captured items (`vendor/.../data/items/`);
2. `data/clientItems.json`: every level-60 wearable in the Forever client, built by
   `python -m scripts.wow_sim_items.build` in `../backend` (`wow_refresh apply` runs it);
3. nothing: the profile is refused.

A captured item with no stats at all (some tier sets) takes them from the client. An item whose
client row lists a `missing` input (random suffix, unknown weapon damage, a stat with no engine
stat) is not loaded.

A random suffix ("Councillor's Sash of Healing") is a member's own roll, and the Forever client has
no table of rolls. So when a member wears one whose client row is refused for its suffix alone,
`src/items/rolledItems.ts` builds it from the client's base item and the armory's stat lines for
that copy (`src/config/armoryStatLines.ts` maps the armory's wording to the client's; any other line
fails the member). It gets an id from its content, at or above 10,000,000, is added to the engine's
items where the profile is built, and travels in each job (`SimJob.rolledItems`) so every worker
thread adds it too. A craftable suffix item stays refused as a candidate: its roll is not known
until it is made.

An item's set comes from the client. The engine counts the live pieces of each set (an item id once)
and applies each bonus the count reaches: flat stats, school spell power and hit or crit go into the
fight, a proc the engine has (Energize) is switched on, and every other bonus line is listed.

## Enchants

`data/clientEnchants.json` holds every permanent enchant in the client by the name the armory shows,
its effects worded like item lines, the spells that apply it, and the inventory types those spells
can target (its slots); the same build writes it. A member's enchant is the engine's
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
replace its own. The presets are the engine's plus `src/presets/` (2H Fury, which the engine has
none for). A member with no talent points spent takes the first of their class's presets that fits
their weapons, talents included, and their numbers carry that as an assumption
(`not_counted.assumptions`). Anything the engine can't represent fails that member with
every reason, because the engine itself ignores what it doesn't know.

Where the reasons come from, and what to add when one shows up:

| Reason | Where |
|---|---|
| item not in the sim's data | the engine's item data |
| no such enchant | the client's enchants, or `src/config/enchants.ts` (exact meaning only) |
| talent data or rank differs | MGA's talent files or the engine's |
| no preset for the spec or weapons | the engine's presets, or `src/presets/` |

Not modelled, so not caught here: whatever an item's, enchant's or set bonus's text
does beyond what the engine parses and no gear effect rule models. `runCheckedBatch` lists it.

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
