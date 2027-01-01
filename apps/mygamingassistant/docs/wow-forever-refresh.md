# Refreshing the WoW Forever data

The routine that keeps `/wow-forever` current with the live game. A scheduled
agent follows it; a person can follow the same steps.

`backend/scripts/wow_refresh/state.json` records the newest Blizzard post already
reviewed. Commit it with every refresh, because the scheduled agent has no other
memory between runs.

## Who runs it

A launchd agent on the Mac with the game, `org.myfreeapps.mga-wow-refresh`, runs this
every day at 06:00 (`backend/scripts/wow_refresh/daily/`). It makes a worktree off
`origin/main`, runs Claude Code headless on `prompt.md`, and shows a macOS notification
when a run fails or leaves a PR open. `run.sh` holds a lock, so two runs never overlap.
Logs are in `~/Library/Application Support/MGAWowRefresh/logs`; a worktree with
unfinished work is kept under `MyFreeApps-worktrees/wow-daily-*`, without its copied
`.env` files. The game's caches default to `/Applications/World of Warcraft/_forever_`
(`scripts/wow_client_paths.py`), so `python -m scripts.wow_refresh apply` needs no flags
or env vars there; set `WOW_FOREVER_HOTFIX_CACHE`, `WOW_FOREVER_QUEST_CACHE` and
`WOW_FOREVER_CREATURE_CACHE` if the game lives elsewhere. `run.sh` doesn't repeat those
paths: `scripts/wow_client_paths.py` is the one place that knows them.

`install.sh` only prints what it would do until you pass `--apply`:

```bash
bash apps/mygamingassistant/backend/scripts/wow_refresh/daily/install.sh                 # show the plan
bash apps/mygamingassistant/backend/scripts/wow_refresh/daily/install.sh --apply         # copy run.sh, write the plist, load it
bash apps/mygamingassistant/backend/scripts/wow_refresh/daily/install.sh --uninstall --apply
```

Re-run it with `--apply` after `run.sh` changes: the agent runs a copy, and a copy that
differs from `origin/main`'s stops with "re-run install.sh". Try the setup without
starting Claude with `run.sh --repo <checkout> --dry-run` (it runs `check` only).

After `--apply`, run it once and read the log (`kickstart -k` restarts a run already in progress):

```bash
launchctl kickstart -k gui/$(id -u)/org.myfreeapps.mga-wow-refresh
tail -f ~/Library/Application\ Support/MGAWowRefresh/logs/*.log ~/Library/Application\ Support/MGAWowRefresh/launchd.log
```

`install.sh --apply` refuses to replace the agent while a run is in progress (`--force` overrides).

**macOS privacy.** A job started by launchd runs `/bin/bash` without the access your terminal has,
and a checkout under `~/Documents`, `~/Desktop` or `~/Downloads` is protected: the first
`git fetch` can fail with "Operation not permitted" (it shows in `launchd.log` or the run log).
Move the checkout out of those folders (for example to `~/Git` or `~/Developer`) and re-run
`install.sh --apply` from it. Granting `/bin/bash` Full Disk Access also works, but it gives that
access to every launchd job and helper that runs bash, not just this one, so prefer moving the
checkout. The smoke test above is how you find out which one you need.

**Sleep and timing.** launchd runs a job missed while the Mac slept when it wakes, but not one
missed while the Mac was powered off. `run.sh` keeps the Mac awake (`caffeinate -i`) during a run,
but its 210-minute timeout is wall-clock: a lid closed mid-run counts toward it, so the timeout can
fire right after wake. A run that never finished is reported by the next run's notification.

The old Windows task ("MGA WoW data refresh", `run.ps1` / `install.ps1`) is **legacy** and
is to be retired once the Mac agent has run cleanly. **Keep it disabled once the Mac agent runs**:
two refreshes a day would otherwise race to open the same PR.
Its logs are in `%LOCALAPPDATA%\MGAWowRefresh\logs`, and the Windows cache defaults
(`D:\World of Warcraft\_forever_`) still apply there.

A cloud routine can't run it: it has neither the game caches nor access to
wago.tools.

## 1. Look for anything new

From `apps/mygamingassistant/backend`:

```bash
python -m scripts.wow_refresh check --record
```

Exit 0 means the data is on the newest client build. Exit 10 means a newer one
exists. Any other exit is a failure: report it, don't treat it as "no update".
`--record` writes the newest build and its date into `dataRefresh.json`
(`newestKnownBuild`, `newestKnownOn`), which is how the site shows that its data is
behind. Commit it even when nothing else changed. After any refresh or check, run
`python -m scripts.wow_provenance` to regenerate `datasetProvenance.json`.

Then read these for posts dated after `notes_reviewed_through`:

- <https://worldofwarcraft.blizzard.com/en-us/news>: this page mixes every version
  of WoW, so read only posts that name Forever. In a WoW Weekly, read only its
  Forever section.
- <https://worldofwarcraft.blizzard.com/en-us/content-update-notes>: hotfix and
  update posts count only if they name Forever, and then only their Forever
  entries. Before launch they cover other versions, so skip them.
- <https://us.forums.blizzard.com/en/wow/c/in-development/wow-forever-beta-discussion/349>
  and any Forever forum category that replaces it. Read staff posts only.

Forum threads have a JSON form: add `.json` to `/t/<id>`, then keep the posts where
`staff` is true. Don't fetch Wowhead, because its robots.txt blocks AI bots.

Blizzard could ship the launch build under a new product id, and `check` would still
report the old one as current. Until `wowf` has a build dated on or after launch,
read <https://wago.tools/api/builds> and look for any new 1.60.x branch.

If there's no new build and no new post, stop. No branch, no PR.

## 2. Regenerate

```bash
python -m scripts.wow_refresh apply
```

It pins the newest builds in `sources.py`, runs every generator, writes
`api-client/src/wow/data/dataRefresh.json` (the build and today's date,
shown on the hub as "Game data: patch … · updated …"; only after every generator
succeeded) and prints a report of what changed, by name. Commit `dataRefresh.json`
with the refresh, and never edit it by hand.

Most Forever items aren't in the client file. The server sends them as hotfixes, so
the item, item page, icon and Best gear generators also read the game's own hotfix cache,
`/Applications/World of Warcraft/_forever_/Cache/ADB/enUS/DBCache.bin` on the Mac (`D:\World of Warcraft\_forever_\...` on the legacy PC). Point elsewhere with
`--hotfix-cache <path>` or `WOW_FOREVER_HOTFIX_CACHE`. `apply` stops before
repinning if the file is missing. It also stops if the client is on a build whose
item layout differs from the pinned one: log into the game once on the new build
and run it again. The game only caches items it has seen, so playing (opening
vendors, loot, the auction house) is what fills the item list in.

A cache that would drop items the committed item list holds is refused: `apply` (before it
repins anything) and every generator that reads the cache stop on two checks. Age: a lower client
build, or on the same build a lower newest hotfix push, than the header of `items.json` records
(both are the server's numbers, the same on every machine). A header that records no push (the
committed one today) can only be dated by its record count, so on the same build a cache with fewer
records than it names is refused too. Coverage: any item id in `items.json` missing from the merged
Item or ItemSparse table, unless the cache marks it removed; this stops the run in whichever generator
first loads the item tables. The client may
reset `DBCache.bin` when it moves to a new build, so a refresh right after a patch can be refused
until the client is on the current build. Log in on the current build and play (bags, vendors, the
auction house, loot) until the named items are requested again, or point `--hotfix-cache` at the
cache that has them. There is no override: building from a cache that lacks them would silently drop
hotfix items already committed. The coverage check runs inside the item generators, after `apply`
has repinned, so a refusal there leaves the worktree for a person (as any failing generator does).
A generator failing stops the run: fix the cause or leave
it for a person, and never hand-edit generated JSON.

Recipes get the same treatment from wago.tools alone: every table the Professions build
reads is the hotfixed export (`useHotfixes=1`), because Forever changes some recipes'
reagents only by hotfix. Just before that build, `scripts.wow_professions.recipe_reagents`
downloads SpellReagents with hotfixes again and writes `backend/data/wow/recipe_reagents.json`
(build, URL, `fetchedAt`). CI checks every committed recipe against it and fails when it
names another build than the pinned one, so commit it with the refresh.

The talent calculator (`/wow-forever/talents`) comes from `scripts.wow_talents.build`. The
trees are the live server's, read from Blizzard's Game Data API (`static-forever-us`), so
the run needs `BLIZZARD_CLIENT_ID` / `BLIZZARD_CLIENT_SECRET` in `backend/.env`; `apply`
stops before repinning if they're missing. The client's own Talent rows are the old Classic
trees and aren't used. Icons come from the client's SpellMisc, else Blizzard's spell media,
so a new talent can mean icons to publish. The run prints nodes outside the 7 x 4 grid and
requirements read backwards; both are left out.

The Changes vs Classic feed (`/wow-forever/changes`) comes from `scripts.wow_changes.build`,
which runs after the talents: it diffs the Forever client against the Classic Era client
(talents from the talent output, items from `items.json`, class spells, quests, zones and
maps from the client tables) into `data/changes/`. New quests get a name only from the
game's quest cache, `Cache/WDB/enUS/questcache.wdb` under the same `_forever_` folder
(`--quest-cache <path>` or `WOW_FOREVER_QUEST_CACHE`; `apply` stops before repinning if
it's missing). Each row's "since" build is worked out from the files the last run wrote,
so commit them with the refresh: the page's "Since last build" toggle needs them.

The downrank calculator (`/wow-forever/downrank`) comes from `scripts.wow_downrank.build`,
which runs after the Changes feed (a spell the feed lists as changed links to it). For
each spell family in `scripts/wow_downrank/families.py` it reads every rank's level, max
level, mana, cast time, amounts and spell-power coefficient from the Forever client
(hotfixes layered like the items, so it takes the same `--hotfix-cache`) into
`data/downrank/spells.json`. A rank the client doesn't have in full comes from Classic
(cmangos numbers, Classic Era cast times) into `data/downrank/classic/ranks.json` and the
run prints it; a rank in neither is left out and printed. Two complete copies of one rank
stop the run. The family icons join the icon map, so a new family can mean icons to publish.

The spellbook (`/wow-forever/spellbook/:class`) comes from `scripts.wow_spellbook.build`,
which runs after the downrank build (it reads the Changes output for the "different from
Classic" mark and the downrank output for its links). For each class's three spell tabs it
reads every trainable spell from the Forever client (`SkillLineAbility`, Spell, SpellName,
SpellLevels, SpellMisc, hotfixes layered, so the same `--hotfix-cache`): ranks, learn
levels, icons and tooltip text with tokens filled. A spell is kept when Classic taught it
(cmangos trainers, quest rewards or books) or Forever added it with a learn level or a
talent. Trainer costs, quest- and book-taught spells, and the text or level of ranks the
client lacks come from Classic into `data/spellbook/classic/<class>.json` (cmangos GPL —
keep LICENSE + README). The run prints how many ranks took a Classic text or level and how
many stayed blank. Spell icons join the icon map, so new spells can mean icons to publish.

The item pages (`/wow-forever/items/:id`) come from `scripts.wow_item_pages.build`,
which runs after the item list: 64 shards under `data/items/pages/` (Forever client:
the item row, bind, vendor price, recipes) and 64 under `data/items/pages/classic/`
(cmangos: vendors, quests, drops with the server's chance, containers) plus
`classic/unseen.json`. The icon map covers every item in `items.json`, so a refresh
that adds items adds icons to publish.

Its last step publishes the new build's icons (`scripts.wow_icons.publish --to r2`,
WebP under `wow/{build}/icons/` in the prod R2 bucket), because the pages load icons
from the build named in `wowIconBuild.json`. The icon map step writes that file
together with `wowIcons.json`: commit both. It needs `scripts/.env.r2`; a
run without it stops there — publish before the PR merges, or every icon shows its
placeholder until you do.

The World Map's satellite view works the same way. `scripts.wow_satellite.build`
(right after the World Map) stitches each zone's and city's picture from the
client's own minimap tiles (the continent WDTs' MAID chunk, 512 px BLP tiles) into
a 2004×1336 WebP — the drawn art's frame at twice the size — under the download
cache (`.../<build>/satellite/`), and writes `data/worldMap/satellite.json` (the
build + the maps that have one). The images are never committed:
`scripts.wow_satellite.publish --to r2` uploads them to `wow/{build}/satellite/`
(skipping keys already there; `--dry-run` lists what it would send), and the API
serves them at `/api/wow/satellite/{build}/{uiMapId}.webp`. A refresh always needs
both, because the manifest names the new build: until they're published the
toggle's Satellite falls back to the drawn map with "Try again". The first build on
a new client downloads ~1,800 tiles (a few minutes; cached per build). Rebuild one
map alone with `python -m scripts.wow_satellite.build <uiMapId> ...` (that run
leaves the manifest alone).

Add `--art` when a post or the report mentions new or changed maps. It re-stitches
`frontend/public/wow-maps/` (one WebP per map, plus `highlight/`), which ships with
the frontend build: the World Map's pan and zoom viewer magnifies that same picture
up to 4×, so there are no map tiles to cut and nothing to publish to R2. Walk graphs
(`public/wow-walk`) aren't part of `apply` because they need a few GB of client
files. If terrain or buildings changed, say so in the PR and leave the rebuild
(`python -m scripts.wow_world_map.walk`) for a machine with room for it.

### Check against Blizzard's item API

`apply` ends with `python -m scripts.wow_verify.build`, which asks
`static-forever-us` `/data/wow/item/{id}` about every item in `vendorItems.json`,
`items.json`, `items/otherItems.json`, `dungeons/lootItems.json`,
`raidPrep/raidPrep.json` and the item pages' vendor prices (about 10,500 lookups, five minutes), and writes
`data/verification/*.json`: the two builds, what was confirmed, and every item
that wasn't. CI requires those files to match the committed data, so run it
again after any other regeneration of these files and commit what it writes.

The API's build can be older than the client's. It fails on any item that is
missing or differs and isn't already recorded:

- **API older than the client:** read the items it lists. When the difference is
  the client being newer, run it again with `--accept`. A recorded item is not
  shown as checked. A difference that looks like a generator bug (one field wrong
  on many items, or a price or reputation need on the Vendors page) is not for
  `--accept`: fix the generator or leave it for a person.
- **API as new as the client or newer:** the data is wrong. `--accept` doesn't
  apply.

The other generated files aren't checked yet; `scripts/wow_verify/coverage.py`
lists each with its reason.

### When the provenance check stops a run

**These ways out are for a person only. The daily run never takes them** (it runs
with `MGA_UNATTENDED=1`, and `--accept-changed-tables` and `--accept-removed`
refuse to run under it): it reports the stop and leaves the PR open. That guards against
accidents (an agent following an error message's advice), not against an agent that
unsets the variable, edits the lists or the JSON, or merges with `--admin`; it is not a
security control. The real control is a non-admin token for the daily run plus CODEOWNERS review, not the variable.

`check --record` and `apply` ask wago.tools which client tables the build has
(`foreverTableCheck.json`) and rebuild `datasetProvenance.json`. Both refuse to
replace committed data with a worse answer, and both leave `dataRefresh.json`
untouched when they stop. Each stop message names its way out:

- **"wago.tools has no <table> for build …":** a table in `EXPECTED_PRESENT`
  (`scripts/wow_provenance/table_check.py`) is gone. If wago.tools had a bad
  moment, run again. If the table was removed or renamed for good, take it out of
  `EXPECTED_PRESENT` (or move it to `EXPECTED_ABSENT`), fix the facts that relied
  on it in the same PR, and run again.
- **"foreverTableCheck.json is not overwritten …":** for the build already
  committed, wago.tools stopped serving a table it served before. Editing the two
  lists never causes this (a table no longer listed is simply no longer asked
  for). If wago.tools really changed its answer, run
  `python -m scripts.wow_refresh check --record --accept-changed-tables <table>`
  (the flag names the table; repeat it per table), then `apply`.
- **"datasetProvenance.json is not overwritten …":** a dataset or a verification
  vanished. If a file went missing, restore it. If a dataset was removed or renamed
  on purpose, run `python -m scripts.wow_provenance --accept-removed <dataset>`
  (the name as in the record, e.g. `items/items.json`; repeat the flag per name).
  A dataset that still exists but lost its verification isn't accepted this way:
  run `python -m scripts.wow_verify.build` to write its manifest again.

## 3. Update the hand-written facts

Generated data doesn't cover these:

| What | Where | After launch |
|---|---|---|
| Profession rows | `data/professions/**`, `confidence: "unconfirmed"` | confirm or correct, then update `PROFESSIONS_DATA_STATUS` |
| Gold tips | `data/gold/goldTips.ts`, `unknown` and `forever` | confirm or correct, then update `GOLD_DATA_STATUS` |
| Guide and page copy | `data/`, `pages/`, `components/` | anything a post contradicts |
| Level cap and launch date | `data/levelCap.ts` | only if Blizzard moves them |

Every change needs a source: a Blizzard post that names Forever, or the Forever
client data itself.

| Source | Use it for |
|---|---|
| Blizzard posts and staff forum posts that name Forever | Forever facts |
| wago.tools branch `wowf` | Forever facts, as "from the client": not proof of how the live game behaves |
| wago.tools `wow_classic_era`, cmangos classic-db, Pawn Classic Era weights | Only what Forever doesn't publish, and always labelled Classic on the page |
| Fan sites, including Forever-only ones like ForeverChanges | Finding something to check, never as the source |
| Beta reports and beta forum threads | Only worded as what happened in the beta |

- Label a fact as Forever-published, Classic-verified or unknown, and never present
  a Classic fact as a Forever one. `forever` on a gold tip means a Blizzard post says it.
- If nothing settles a fact, leave it unconfirmed. A guess is worse than a label.
- Never invent coordinates, ids, stat values or drop rates.
- Don't copy Questie or ForeverGuide data, which is unlicensed.
- Use the `wow-forever-expert` agent where it's available to review WoW facts.

## 4. Verify

From `apps/mygamingassistant/backend`:

```bash
pytest tests/test_wow_refresh.py tests/test_wow_verification_manifests.py tests/test_wow_food_generator.py tests/test_wow_professions_generator.py tests/test_wow_world_map_generator.py tests/test_wow_raid_consumables.py tests/test_wow_items_generator.py tests/test_wow_items_hotfix_cache.py tests/test_wow_item_names.py tests/test_wow_gear_generator.py tests/test_wow_icons_generator.py tests/test_wow_satellite_generator.py tests/test_wow_item_pages_generator.py tests/test_wow_explore_generator.py
```

From `apps/mygamingassistant/frontend`:

```bash
npx vitest run wow
npx tsc --noEmit
npm test --workspace=@mygamingassistant/api-client
```

The addons' generated `Data.lua` files (MGA Waypoints, Professions, Explorer, …) are
`toMatchFileSnapshot` tests: when the data under them moved, rewrite them with
`npx vitest run src/__tests__/wow<Addon>Addon.test.ts -u` and commit them with the data.

A failing route test usually means a recipe's skill values moved. Fix the
hand-picked route in `data/professions/crafting/*Route.ts`; don't loosen the test.

A failing pinned item in `test_wow_items_generator.py` means the client changed
that item or a budget table. Check the item on a Forever tooltip. If the game
shows the new numbers, update the pin and say so in the PR.

## 5. Ship

Before pushing, run `git status --short` and `git diff --stat origin/main` and remove stray files (`*-E` from
`sed -i -E` on macOS, `*.bak`, `*.orig`, `*~`, `*.tmp`, `.DS_Store`, scratch files). Change files with your editor
tool; if you use sed, `sed -i ''` on macOS (BSD) and `sed -i` with GNU sed. `test_no_editor_or_sed_leftovers_are_tracked` fails the PR on a tracked one.

1. Branch `chore/mga-wow-refresh-<build or date>` from a freshly fetched
   `origin/main` (a local `main` may be behind).
2. Set `notes_reviewed_through` in `state.json` to the newest post you read.
3. Open a PR whose body has the report, each hand-written change with its source,
   and anything left for a person.
4. Once CI is green, merge with `gh pr merge <number> --squash --admin`. The repo requires a
   review that the operator has waived for this repo. Never merge with failing checks.
   Merging deploys MyGamingAssistant.

Leave the PR open and say why, instead of merging, when:

- a generator or test had to be changed to get it passing
- a recipe, zone, flight point or food was **removed**
- a post changes something the page's logic assumes (level cap, launch date, skill
  caps), not just a value
- a source is ambiguous
- the item check needed `--accept`
- the provenance check stopped the run (a person alone may take `--accept-changed-tables`,
  `--accept-removed` or an edit to `EXPECTED_PRESENT` / `EXPECTED_ABSENT`)

## 6. Check the live site

After the deploy, confirm <https://mygamingassistant.myfreeapps.org/wow-forever>
and its `/food`, `/professions`, `/gold`, `/compare` and `/map` pages load and show
the new build (on `/compare`, search an item by name and check the client build
under the result). A scheduled agent has no browser, so it can only fetch them: say that in its
report, so a person knows a hand check is still owed.
