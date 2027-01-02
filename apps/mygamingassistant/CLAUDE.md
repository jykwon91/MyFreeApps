# MyGamingAssistant — CLAUDE.md

## Project

**MyGamingAssistant** — a single-user, self-hosted lineup and utility management tool
for tactical FPS games (Valorant, CS2). Core value: store and visualize lineup throws
overlaid on game minimaps. Also hosts **companion** games — static per-game pages
with no maps (currently World of Warcraft: Forever: a World Map, profession leveling
guides, item compare, gold tips and more). Part of the MyFreeApps monorepo.

**Single-user app:** There is NO `/register` route. The operator account is seeded at
boot time from `SEED_USER_EMAIL` + `SEED_USER_PASSWORD_HASH` env vars. Production boot
fails loudly if those vars are missing.

## Canonical App

**MyBookkeeper is the canonical app.** MyGamingAssistant mirrors MBK for all Tier-1
and Tier-2 infrastructure byte-for-byte (auth, security, Docker, Caddy, deploy workflow)
except for:
- App name, ports, and domain
- Single-user design (no /register route, seed user from env)
- Domain models (Game, Map, MapZone, Site, UtilityType, Source, Lineup, etc.)

Before adding any infrastructure feature to MGA, open the matching MBK file first.

## Stack

| Layer | Tech |
|---|---|
| Backend | FastAPI, Python 3.12, SQLAlchemy 2.0 (async), PostgreSQL 16, Alembic, Pydantic 2 |
| Auth | fastapi-users, JWT Bearer |
| AI | Anthropic Claude SDK (future phases) |
| Shared infra | `packages/shared-backend/platform_shared` |

## Directory Map

```
apps/mygamingassistant/
├── backend/
│   ├── alembic/               DB migrations
│   ├── app/
│   │   ├── api/               Flat route handlers (thin — delegate to services)
│   │   ├── cli/               CLI entrypoint — python -m app.cli load-fixtures
│   │   ├── core/              Config, auth, enums, security, permissions
│   │   ├── db/                Session factory + Base (re-exports from platform_shared)
│   │   ├── fixtures/          JSON fixture files (games, maps, utility types)
│   │   ├── models/            Domain-per-directory ORM models
│   │   ├── schemas/           Domain-per-directory Pydantic schemas
│   │   └── services/          Business logic services
│   └── tests/
├── api-client/                @mygamingassistant/api-client — platform-neutral code shared with the phone app: lineup-library API, WoW data and logic (src/wow)
├── desktop/                   Reserved — Tauri shell (Phase 7)
├── sim/                       Vendored SimForever combat sim (third-party) — standalone npm package, see sim/README.md
├── docker/
├── docker-compose.yml
└── CLAUDE.md
```

## Port Assignments

| Service | Port |
|---|---|
| Caddy (docker) | 8096 (host) → :80 (container) |
| Backend (uvicorn) | 8004 |
| Frontend (dev) | 5176 |
| PostgreSQL (dev) | see docker-compose.yml |

Domain: `mygamingassistant.myfreeapps.org`

## Domain Models

### Game domain
- `game` — slug + name + `kind` + side labels (attacker/defender or T/CT)
  - `kind` is `lineups` (map/lineup library) or `companion` (static feature pages,
    no maps — WoW Forever). CHECK `ck_game_kind`.
  - Side labels are nullable; `ck_game_lineup_side_labels` requires them on
    `lineups` games. The classifier's reference data only lists `lineups` games.
- `map` — belongs to game; slug + name + minimap URL
- `map_zone` — polygon overlay zones on a map (A main, B site, etc.)
- `site` — bomb sites / objective sites on a map
- `utility_type` — per-game utility types (smoke, flash, molotov, recon, etc.)

### Lineup domain
- `source` — a YouTube playlist or channel that lineups are ingested from (soft-deleted via `deleted_at`)
- `source_sync_job` — one sync of a source: queued → running → succeeded / failed, with counts and a
  failure `error_code` (what the UI routes on: Retry, Edit scope, or none) plus a short reason. A sync
  fails only when it stops early or every new video failed to fetch; private/deleted/members-only
  entries are skipped (`skipped_count`), not errors; chapters whose last attempt this sync used are
  `abandoned_count` (retried only after `python -m app.cli reset-ingestion-chapter`). The `pending/` objects abandoned
  chapters left in storage are swept by `docker compose -f apps/mygamingassistant/docker-compose.yml exec api python -m app.cli sweep-abandoned-frames [--delete]`
  (the `MINIO_*` settings of the environment it runs in name the bucket). Without `--delete` it prints `  would delete <key>` lines and
  `Dry run, nothing deleted: N object(s) of M abandoned chapter(s) would be deleted.`; with it, `  deleting <key>` for every key before any
  is removed, `  FAILED <key>` for each one storage refused (exit 1; re-run retries), then `Deleted N object(s) of M abandoned chapter(s); K could not be deleted.`
  Only chapters idle a day, none a lineup names; their rows stay locked while it runs, so a reset or sync waits. At most one queued/running job per source (partial unique index), so pressing
  Sync again returns the running job. The API button and the scheduler both go through
  `source_sync_job_service`; an active job with no progress for `STALE_AFTER` is marked failed when
  next read or started (`app/core/source_sync_job_constants.py`).
  The daily scheduler job `purge_source_sync_jobs` deletes finished jobs older than 90 days (`JOB_RETENTION`),
  never a source's newest (the source list shows it) and never an active one.
- `lineup` — A → B trajectory (source + destination zone/site, side, description)
- `lineup_package` — named collection of lineups
- `lineup_package_lineup` — M2M join

## Per-game features (game registry)

A lineup game uses the generic pages under `/:gameSlug`. A companion game owns its
own pages, registered in `api-client/src/constants/companionGames.ts` (shared with the phone app; `frontend/src/games/registry.ts` has its lookups) and routed by
`frontend/src/games/<slug>/routes.tsx`, which `src/routes.tsx` mounts BEFORE
`/:gameSlug`. `GameGrid` links every card through `getGameLandingPath()`. Game
pickers in the lineup library use `useLineupGames()` so companion games never
appear where a map must be chosen.

To add a companion game: a `kind: "companion"` row in `app/fixtures/games.json`,
a registry entry, and a `src/games/<slug>/` folder (data, components, pages, routes).

### WoW Forever (`/wow-forever`, `/wow-forever/items`, `/wow-forever/items/:id`, `/wow-forever/map`, `/wow-forever/professions`, `/wow-forever/recipes`, `/wow-forever/recipes/farm`, `/wow-forever/recipe-drops`, `/wow-forever/raid-prep`, `/wow-forever/goal-planner`, `/wow-forever/food`, `/wow-forever/gold`, `/wow-forever/auction-house`, `/wow-forever/compare`, `/wow-forever/gear`, `/wow-forever/pre-bis`, `/wow-forever/vendors`, `/wow-forever/macros`, `/wow-forever/dungeons`, `/wow-forever/rares`, `/wow-forever/library`, `/wow-forever/legacy`, `/wow-forever/races`, `/wow-forever/races/:race`, `/wow-forever/talents`, `/wow-forever/spellbook`, `/wow-forever/trainers`, `/wow-forever/downrank`, `/wow-forever/changes`, `/wow-forever/server-status`, `/wow-forever/ask`)

- All public, static, no backend of its own for content. Content is typed data under
  `api-client/src/wow/data/` — don't state Forever facts that aren't published.
- **Check item facts against Blizzard first.** Item data a page shows as Forever's is checked against
  Blizzard's Game Data API (`python -m scripts.wow_verify.build`, needs `BLIZZARD_CLIENT_ID` / `_SECRET`);
  the record is `data/verification/*.json`, and CI fails when it doesn't match the data. A new generated
  JSON file needs a source in `scripts/wow_verify/claims.py` or a reason in `coverage.py`. See
  `docs/wow-forever-refresh.md`.
- **Where WoW code lives.** Everything that isn't the website's own UI is in `api-client/src/wow/`
  (`api/`, `types/`, `data/`, `lib/`, `scoring/`, `gear/`, `crafting/`, `food/`, `gathering/`, `gold/`, `prices/`,
  `parsing/`, `worldMap/`, `hooks/`), shared with the phone app. **New data, logic, types, endpoints and
  hooks go there**, not in `frontend/`. Import it as `@mygamingassistant/api-client/wow/<folder>/<file>` (relative
  paths inside the package). `frontend/src/games/wow-forever/` holds `components/`, `pages/`, `routes.tsx`,
  `web/` and the few files only the website can run, in the same folder names: the addons' `?raw` files and
  zip/download code, operator triage, drag-and-drop planner helpers, hooks that drive the page (map, scrolling,
  address bar, routing), the captcha and screenshot-reader availability. In the rest of this section a path like `data/…`, `lib/…` or `hooks/…` is under
  `api-client/src/wow/` unless the file is one of those; `components/`, `pages/` and `web/` are the website's.
- **Raids on the phone.** `/wow-forever/raids/:webId` (a posted raid, public and read-only to anyone with its unguessable link) has a phone screen:
  `mobile/src/features/wow/raids/RaidScreen.tsx` (route `raids/[webId]`), its words in `data/raidPageCopy.ts`, its time and error wording in
  `lib/raidTime.ts` and `lib/raidPageError.ts` (the website passes `extractErrorMessage` as the fallback), its icon and banner addresses in
  `lib/raidIconUrl.ts`. The phone can't open the raid's website link, so a phone-only screen (`raids/index`, a "Raid sign-ups" row on the WoW menu in
  the Gear section, next to Raid preparation) takes the pasted link or id (`lib/raidLink.ts`; a pasted leader planner link is cut down to the raid, its key never kept).
  Nothing is persisted: a raid id is a capability link. Reads pause while the screen is out of view, and a 429 holds them (`useRateLimitHold`, fed by `useHoldOnRateLimit`, which the guild reads share; no polling, no read on return or on reconnecting, then one read when the wait ends).
  The group planner (`/raids/:webId/plan`) stays `not_on_mobile`: it needs the leader's two-hour Discord link and saves. Tests: `wowRaid.test.tsx`,
  `wowRaidsEntry.test.tsx`, `wowRaidLink.test.ts`, `wowRaidIconUrl.test.ts`.
- **Shared code reaches the app through the injected platform** (`types/platform/wowPlatform.ts`; the
  website's is `frontend/…/web/webPlatform.ts`, set in `main.tsx` and `test/setup.ts`):
  `hooks/useWowSearchParams.ts` for the query, `lib/platform/deviceStorage.ts` for saved values,
  `lib/platform/visitStorage.ts` for text kept only for the visit (the Ask chat, a suggestion draft),
  `lib/platform/reloadApp.ts` for "Try again" after a failed `import()` on pages not yet on the phone
  (races, Hunter pets, class changes, crafting data, the farm data and the icon map retry in place with
  `hooks/useRetryableLoad.ts`; use that for any page the phone gets), `lib/platform/notify.ts` for toasts,
  `dataFiles` for the big data files and walk graphs, `randomUuid`, `turnstileSiteKey` and `preloadImage`, and
  `useRefetchOnFocus` (a React hook, like `useSearchParams`: the tab or the app coming back to the front).
  The Suggest a feature page's state is one hook, `hooks/featureRequests/useSuggestPage.ts`, for both apps;
  the phone sends an idea behind the same Turnstile check (`@platform/mobile/captcha`, the site key in
  `mobile/src/constants/api.ts`, `EXPO_PUBLIC_TURNSTILE_SITE_KEY=""` against a local backend).
  Data names a line icon (`types/wowSymbolName.ts`) and the website draws it (`web/wowSymbols.ts`). Data is
  loaded with plain `import("….json")`, which Vite and Metro both read; no `?raw`, `?url` or `import.meta`.
  `api-client`'s lint rule (`eslint/platformNeutral.js`), its `platformNeutral.test.ts` and its DOM-less
  `tsc` (only `src/globals.d.ts`) enforce this. Don't read the platform while a module loads: it is set after
  the imports. A website test that mocks `@platform/ui`'s toasts or the captcha key hands them to
  `configureWowPlatform`; one that resets modules uses `test/resetWowModules.ts`.
- Class names written in shared data are drawn by the website because `frontend/src/index.css` names
  `api-client/src/wow` as a Tailwind `@source`.
- Cooking & Fishing (`/wow-forever/professions`, `?p=cooking|fishing`) is
  hand-written data in `data/professions/`, researched in the beta and
  re-checked against the launch client on 2026-11-05: every row carries
  `confidence: "confirmed" | "unconfirmed"`. Rows still unconfirmed depend on
  server-side facts (trainers, vendors, quests, fishing zones) — confirm them
  in game or from a Blizzard post, then bump `PROFESSIONS_DATA_STATUS.checkedOn`.
- **Provenance badges — the ONE "where is this from" system.** Every fact that
  needs a source tag uses `components/shared/ProvenanceBadge.tsx` (a button:
  hover, keyboard focus or a tap shows what the tag means; Escape / a tap
  elsewhere closes it). Categories are `types/provenance/provenance.ts`; labels,
  descriptions, order and details live only in `data/provenance/provenanceLabels.ts`:
  "Seen in game" (+ date, addon captures), "Official" (Forever team posted it),
  "Game files" (the Forever client — never for server-side facts like
  trainers, vendors, drops), "Classic data" (Classic Era, may differ) and
  "Unconfirmed" (dashed; beta reports land here). Data fields stay as they are;
  small pure mappers in `lib/provenance/` turn them into a tag
  (`confidenceProvenance`, `goldProvenance`, `poiProvenance`,
  `gearSourceProvenance`, `itemSectionProvenance`). Badges are neutral
  outlines — icon + word, never colour. In a tagged list a row with no badge
  has been checked against Forever. `ProvenanceGuide` ("How to read these
  tags") renders under every WoW page via `withLegalNotice`. Never add a
  second chip, label string or "may differ in Forever" sentence — tag the fact
  instead. Not provenance (keep separate): "Source unknown", route-type
  badges, Compare's input-method note, auction price credits.
- Professions also has crafting guides (`?p=alchemy|blacksmithing|enchanting|engineering|leatherworking|tailoring|firstaid`,
  `&skill=N`, `&spec=<choice>`). The picker (`data/professions/professionPicker.ts`) groups
  Crafting vs Gathering vs Secondary; `isCraftingProfession` / `parseGuideProfession`
  (`lib/guideProfession.ts`) are the only list of what's crafting — never
  hard-code profession keys. **First Aid** is listed under Secondary but is a
  `CraftingProfession` (it renders `CraftingGuideView`): bandage-only route;
  its Expert rank is a book (`kind: "book"`, vendors per faction) and Artisan
  the Triage quest (`kind: "quest"`), both with a per-faction boat-trip note
  and Directions (`data/professions/crafting/firstAidTrainers.ts`). Forever
  moved the healing potions from Alchemy to First Aid. What each guide shows is
  `crafting/craftingFeatures.ts`: every crafting profession gets the prices
  panel (overrides) and the cheapest route, and a three-way route choice
  (`CraftRouteMode`: Cheapest / Most profit / Default, `hooks/usePricedRoute.ts`).
  **Most profit** (`profit` feature; every profession but Enchanting, which makes
  no items): the same DP as the cheapest route over NET cost per craft =
  materials − what the made items sell for after the house's cut
  (`lib/auctionHouse/productSale.ts`, the one notion of a product's auction value,
  shared with the reagent-demand tooltip; `AUCTION_CUT`). Net can be negative (a
  profit); the switch penalty uses its size. A product counts only with at least
  `MIN_PRODUCT_LISTINGS` (5) listings, else it sells for 0 and the row says
  "none" / "thin"; bind-on-pickup items with no auction price sell for 0 (no
  vendor price in the data). Product sale prices ignore typed overrides. A row
  says when you'd make more than the units on sale. Tests: `wowCraftProfit.test.ts`,
  `wowCraftModeToggle.test.tsx`.
  Recipes Forever added and no Classic source teaches get a "Source unknown"
  chip and never a Classic trainer (`sourceUnknown`, `learnAt.newInForever`).
  **Recipe vendors** (every guide but gathering; `components/recipeVendors/`,
  pure logic in `lib/recipeVendors/`, `wowRecipeVendors.test.ts`): a "Recipe
  vendors" section (`#vendors`, Classic data badge) lists every vendor-sold
  recipe grouped by vendor — name · title, place · coords, faction, distance
  from the World Map's saved zone/position (`zoneToWorld` + `yardsBetween`;
  other continent = "boat or zeppelin"), price (cmangos `BuyPrice`, written as
  `price` on a source only when someone sells it), limited stock and
  `directionsHref`. Your faction + neutral first, the other faction behind a
  toggle. Route rows whose recipe you buy get a "Buy X from <nearest vendor>"
  line (`RecipeBuyLines`): crafting rows from `learnAt`, Cooking rows from
  `CraftStep.recipes` (food ids), and a `buysBook` milestone from the rank
  book in `recipeSources.json` `books` (`RANK_BOOKS` in `wow_food/build.py`:
  Expert Cookbook, Expert Fishing). A recipe with no Classic vendor is never
  given one.
  **Rank trainers** (Journeyman / Expert / Artisan): a crafting rank-up and the
  Cooking / Fishing milestones (`teaches`) list EVERY trainer who teaches the rank
  to your faction (neutral too), capitals first, the World Map zone you saved
  first (`RankTrainerList`, `data/professions/rankTrainers.ts`), each with a map
  link and a Classic data badge. **GENERATED** by
  `python -m scripts.wow_world_map.rank_trainers` (cmangos `npc_trainer` rank
  spells + the committed services/zones; in `wow_refresh`) into
  `data/worldMap/classic/classicRankTrainers.json`. A milestone's `npc` names the
  book seller / quest giver (`MilestoneWhere`). Tests:
  `tests/test_wow_rank_trainers_generator.py`, `src/__tests__/wowRankTrainers.test.ts`.
  **Trainer recipe lists** (`?trainer=<npcId>` on a crafting profession's trainer
  page): clicking a trainer name opens a panel listing every recipe they teach,
  the forever-adjusted learn skill, the training cost and can-learn status. Only
  crafting professions (`isCraftingProfession`) get clickable trainers; gathering
  professions render names as plain text. Data in
  `data/professions/crafting/classic/trainerNpcSpells.json` — **GENERATED** by
  `python -m scripts.wow_professions.trainer_npc_recipes` from cmangos
  `npc_trainer` / `npc_trainer_template` and `classic/trainerSkills.json`.
  `useTrainerNpcSpells` (module-level `useSyncExternalStore`),
  `lib/trainers/trainerRecipes.ts` (pure; skill status logic),
  `components/trainers/TrainerRecipesPanel.tsx` (panel + NumberField for skill
  input, `?skill=` param). Tests: `tests/test_wow_trainer_npc_recipes_generator.py`,
  `src/__tests__/wowTrainerRecipes.test.ts`. Trainer names are dotted-underlined
  and the list says "Click a trainer's name…" — they looked like plain text
  before (operator couldn't find the lists, 2026-11-16).
  **What each rank teaches** (the operator's "what do Journeyman, Expert and
  Artisan tailors train?"): each crafting rank card has a "What <rank> teaches
  · N recipes" toggle (`RankRecipesList`, closed by default) listing every
  trainer recipe of that rank once — union of every NPC in `trainerNpcSpells`,
  enriched from the recipe book (spells it lacks skipped), with skill, cost and
  a "<Spec> only" chip (`TrainerRecipeRow.spec`). Rank = the highest rank whose
  training skill the recipe's skill has reached (Apprentice 1–49, Journeyman
  50–124, Expert 125–199, Artisan 200+), the same rule as `recipeRank`
  (`lib/trainers/rankRecipes.ts`). Gathering, Cooking and Fishing get none.
  **Only from:** a recipe at most `RANK_RECIPES_COPY.onlyFromMax` (2) of your
  faction's trainers teach names them under the row with coords + map link
  (`lib/trainers/recipeOnlyFrom.ts`, `RecipeOnlyFromLine`) — Shadoweave is only
  Jalane Ayrole (A) / Josephine Lister (H), "Master Shadoweave Tailor"; the
  operator couldn't find it at regular tailors. None of yours → "No <faction>
  trainer teaches it".
  **Your character marks the rows** (operator: "why are you not considering my
  own profession level and recipes?", 2026-11-16): `useMyProfession` reads the
  saved `characterSlug` (`GET /wow/characters/{slug}`; 404 = no character) →
  `myProfession` (skill, cap, known recipe spells via `recipeSpell`), shown by
  `MyProfessionLine` ("Marked for … Tailoring 204/225", or "Pick character").
  `markTrainerRecipes`: Known wins (even above your skill), else Can learn /
  Needs N; an unknown specialization recipe stays unmarked (Blizzard doesn't
  say which spec), and a character of the other faction marks Known only.
  Status is a word chip (`TrainerRecipeStatusChip`), never colour alone; the
  toggle adds " · N you can learn" / " · all known". The single-trainer panel
  uses the character's skill instead of its typed box.
  Tests: `wowTrainerRecipes.test.ts` (`rankRecipes`), `wowMyProfession.test.ts`, `wow-forever-trainers.spec.ts`.
  **Where to learn a recipe** (`RecipeLearnDetail`, used by the Recipes page
  rows and item pages' Crafted section via `CraftedByList`): a trainer recipe
  lists your faction's trainers of the rank covering its skill
  (`lib/recipes/recipeTrainers.ts` `recipeRank`; below 50 = Journeyman),
  narrowed to the NPCs whose `trainerNpcSpells` list has the spell (whole rank
  list when none do or it's loading), via `RankTrainerList`; non-list ranks
  (book / quest / dungeon) render `CraftRankTrainer`. Forever-new trainer
  recipes keep their "source not known yet" line. A pattern recipe links the
  pattern (`ItemNameLink withIcon`) and its Classic sources.
  Herb / ore nodes carry their gathering skill (Forever `Lock` table) in the
  `objectSpots` rows. Each guide has trainers, rank-ups (Artisan Enchanting = Annora in Uldaman), a
  hand-picked route to 300 (`data/professions/crafting/*Route.ts`, joined to
  the recipe data by spell id — `wowCraftRoute.test.ts` checks it runs 1→300
  with no gaps, never past a rank cap, never crafting a recipe at grey or
  before it can be learned), expected crafts per row (Classic skill-up
  formula, `crafting/craftRoute.ts`) and a shopping list (bolts / motes the
  profession makes itself are expanded into raw materials). The skill lives in
  `?skill=` (wins for that visit) and `mga.wowForever.professions.skill.v1`.
  **Specializations** (Blacksmithing, Leatherworking, Engineering; `data/professions/crafting/craftingSpecs.ts`,
  `crafting/craftSpecs.ts`): a decision row at the fork, and a spec picker that
  filters the route's options by `recipe.spec` ("Not chosen yet" shows all,
  each with a chip). Kept in `?spec=` (wins for that visit) and per profession
  in `mga.wowForever.professions.spec.v1`. Spec quests, skills and levels are
  Classic. **Smelting**: a miner's profession (`SMELTS_FOR` in `build.py`) gets
  `smelting` in its JSON, and the shopping list counts ore, not bars.
  **Skinning**: leather and hides carry `skinning.mobs` (a beast per best zone,
  its densest pack, else the beasts themselves) with Directions; leather you
  skin is never expanded into the scraps Leatherworking could make it from.
  **Item lines** (Engineering; `effects` in `craftingFeatures.ts`): each recipe
  carries `effect`, its item's Forever tooltip (`wow_professions/effects.py`;
  rolled amounts read "26 to 34" from SpellEffect `Variance`, as the game
  prints them); a part with no tooltip reads "A part for other ... recipes"
  (`crafting/craftEffect.ts`), anything else shows nothing.
  Enchants carry `effect` too, from their own spell tooltip ("Permanently
  enchant ... by 6."; `$ecN` filled from the SpellItemEnchantment the spell's
  ENCHANT_ITEM effect points at); it shows in the recipe hover card
  (`RecipeTooltipCard`, `RecipeEntry.effect`) and on guild Help each other cards.
  **Camp objects** (every crafting guide, section `#camp`, `CampObjectsSection`):
  the generator marks a recipe `camp: true` when its item's tooltip has "Requires a
  Campfire nearby." (`mark_camp_objects` in `effects.py`) and stores that tooltip as
  `effect` with the `$?$PL<N[..]` player-level branches resolved for level 60
  (`resolve_level_branches`). Tier 2/3 objects are taught by `Blueprint:` items
  (game files); who drops each Blueprint is server-side, so
  `data/professions/crafting/campBlueprintDrops.ts` holds it from player guides and
  shows it Unconfirmed — a Blueprint missing there reads "isn't known yet" (the
  Arcane Forge, on purpose). Mining's camp items stay in its own `mining.json` `camp`.
  **Recipe data is GENERATED** — `python -m scripts.wow_professions.build`
  (from `backend/`) writes `data/professions/crafting/{tailoring,enchanting,alchemy,blacksmithing,leatherworking,engineering,firstaid,mining}.json`
  (`mining.json` = Mining's own smelts + camp items, with each smelt's `focus`)
  (with `smelting` / `specs` where they apply; teaching items are found by
  prefix — Pattern/Formula/Recipe/Plans/Schematic/Manual/Blueprint — and by the
  profession's skill line or its Forever child lines, e.g. First Aid's 2942)
  from the Forever client, plus `classic/trainerSkills.json` and
  `classic/sources.json` (cmangos GPL — keep LICENSE + README).
  `tests/test_wow_professions_generator.py`, `tests/test_wow_engineering_generator.py`. A route row that names a spell
  missing from the data throws, so re-run the route test after regenerating.
  **Every client table is read with hotfixes** (`wago_table(..., hotfixes=True)`): Forever changes some
  recipes only by server hotfix (Major Mana Potion is 2 Dreamfoil, 1 Icecap, 1 Crystal Vial; the client file
  still says 3 / 2 / 1). `python -m scripts.wow_professions.recipe_reagents` (in `wow_refresh`, right before
  the build) records the evidence: `backend/data/wow/recipe_reagents.json`, SpellReagents with hotfixes for the
  pinned build, its wago.tools URL and `fetchedAt`. `tests/test_wow_recipe_reagents.py` fails when any recipe's
  reagents differ from it (crafting files, `makers`, `recipeItems.json`, item pages, `advisor/cooldownCrafts.json`),
  when it names another build, or when a professions generator reads a table without hotfixes. Regenerate in
  this order: `recipe_reagents`, `build`, `abilities`, then the item pages (`wow_item_pages.build`, or
  `python -m scripts.wow_item_pages.crafted` on a machine without the client hotfix cache: it rewrites only the
  pages' crafted-by facts, as the full build would).
  **Season of Discovery recipes are left out**: the Classic Era client shares its tables with
  SoD, so its copies (Earthen Vest 439100 next to the trainer's 8764) look like old Classic
  recipes. A recipe is kept only when it's `newInForever`, comes with the skill, or a real
  Classic source teaches it (`crafts.classic_source`, written as `learn.classic`:
  `trainer` = cmangos trainer, `item` = a cmangos item teaches it (the Forever pattern, or the
  Era client's for patterns Forever's item table lacks), `start` = came with the skill in
  Classic, `quest` = a cmangos quest reward, `npc` = a cmangos gossip script). Never filter by
  spell-id range or name. `madeBy` ignores the dropped ones too. Checked against Battle.net known
  recipes (topdeadcenter, 2026-11-15): no dropped recipe is known by anyone.
  A kept recipe the Forever client names no teaching item for is `learn.source: "trainer"` only
  when a cmangos trainer teaches it; otherwise `crafts.classic_learn` labels it from Classic, strongest
  evidence first: the Era client's pattern when something gives it (`item`, skill moved as Forever
  moved the recipe → `estimated`), the quest (`quest` + `quests[{id,title}]`), the named NPC or
  object (`npc` + `npcs`: creature `GossipMenuId` / type-2 object `data3`), then the pattern with no
  source. The Forever hotfix item tables (wago + client cache) had none of these patterns
  (2026-11-15). The only "trainer" recipe outside `trainerSkills.json` is Elixir of Minor Strength
  2329 (came with Classic's skill; no Classic teacher). Quest / NPC recipes behave like patterns in
  the cheapest route (only once ticked).
  `src/__tests__/wowCraftingClassicSources.test.ts`. After regenerating, also re-run
  `wow_item_pages.build`, `wow_gear.build` and `wow_icons.build` (they read these files).
- **Recipes** (`/wow-forever/recipes`, `?q=` `&p=<profession>` `&c=<category>`): one search over
  every crafting profession's recipes plus Cooking (`lib/recipes/buildRecipeBook.ts`, loaded once by
  `loadRecipeBook`). Search ranks name > recipe item > exact ingredient > ingredient words > typo
  (`searchRecipes`); nothing lists until there's a query or a filter. "Makes" comes from the made
  item's game class (`creates.itemClass`, written by the professions generator — weapons vs armor,
  which the Auction house folds into one "gear" place) and its Auction house place
  (`recipeCategory`), never from the name. Forever-only recipes reuse `sourceUnknown` + its chip;
  recipe-item sources are Classic data with the provenance badge. An opened row prices the craft
  (`RecipeCraftCost`, the item page's `CraftedPrices`; closed rows read no prices). Auction prices
  only: `sources.json` has no vendor price for reagents. With a material unpriced, `MaterialsCostValue`
  says "at least" and names it. Tests: `wowRecipeCraftCost.test.tsx`.
- **Farm the materials** (`/wow-forever/recipes/farm?r=<recipe key>`, `&fit=1` = only mobs farmable at
  the saved level): linked from every opened recipe (`RecipeFarmLink`). One section per material
  (`lib/farm/buildFarmPlan.ts`); a crafted one is broken into its own sections when crafting is the only
  way, or your profession makes it and it isn't a transmute, skinned or always sold (loop guard, depth
  `MAX_FARM_DEPTH`). Creature drops come ONLY from `data/farm/classic/farmDrops.json`
  (`python -m scripts.wow_farm.build`, in `wow_refresh`; rates from `wow_item_pages/loot_chances.py`,
  world pools included), NOT from the professions `sources.json` mob rows, which are a trimmed per-zone
  summary; vendors, gathering, skinning and the rest still come from `sources.json`. The generator ranks
  open-world mobs by drop chance and keeps elites, rares, bosses, few / slow / scripted spawns, town
  guards and reputation targets out of the ranking, counted and listed separately. Re-run it after the
  professions, food or item-page generators. Tests: `test_wow_farm_generator.py`, `wowFarmPlan.test.ts`,
  `wowFarmMaterialsPage.test.tsx`, `e2e/mocked/wow-forever-recipe-farm.spec.ts`.
  The page's words and the choices of what a section shows (`farmText.ts`, `farmSectionLayout.ts`, `withFarmFits.ts` for the "only mobs I can farm" key, the skinning beasts' note in
  `crafting/skinningBeasts.ts`) are in the api-client, shared by the website and the phone. `useFarmData` retries a failed load in place.
  Phone: `mobile/src/features/wow/farm/FarmScreen.tsx` (route `recipes/farm`, the Recipes route moved to `recipes/index`), opened from
  `RecipeFarmLink` in an open recipe. A card per material with its icon, a chip strip that brings a card to the top, the same drops, vendors,
  skinning and disenchant lines as the website, and "Only mobs I can farm" in the route (`fit=1`). `wowPhoneHref` knows the page through
  `PHONE_WOW_SUBPAGES` (it isn't a menu page). Not on the phone yet: the "Show it on the World Map" link (the website's `#view=` pins, which
  the phone's map doesn't read yet) and the directions on each mob row. Tests: `wowFarm.test.tsx`, `wowFarmLoad.test.tsx`, `wowRecipeFarmWithoutBigData.test.ts`, `wowFarmText.test.ts`.
- **Drop-only recipes** (`/wow-forever/recipe-drops`, `?p=<profession>` default Enchanting, `&source=open-world|dungeon|raid|random`,
  `&sort=odds`, `&trade=ah|bop` = only tradeable / only bind-on-pickup by `bindOnPickup`): crafting recipes whose item no vendor sells and no quest gives (`lib/dropRecipes/buildDropRecipes.ts`,
  from `loadAllCraftingData`). Dungeon / raid drops come from `sources.json`'s `instance` + `instances` (the professions
  generator reuses the item pages' `load_finder` / `instance_rows`; one TS decoder, `data/instanceDropDecode.ts`, for both).
  Empty list: `emptyDropRecipesMessage` says why when the profession has none of the picked `trade` at all (Alchemy has no
  bind-on-pickup drop-only recipe: its BoP ones are vendor / quest / Forever-new), else the generic "try All" note.
  A random drop (world pool or `COMMON_DROP_MOBS`+ kinds) NEVER lists mobs as a farm spot — only a level range — except
  a mob at `RARE_DROP_PERCENT`+ (e.g. Greater Stamina's 7.7% mob in a 363-mob pool). Trade line from `learn.bop`
  (Forever client `ItemSparse.Bonding` 1, written by the generator): bind-on-pickup never gets an Auction House link.
  `&who=<character slug>` crosses out (never hides) the recipes that Blizzard character knows (`useKnownDropRecipes` →
  `myProfession`, which reads primaries AND secondaries so First Aid works, on Trainers too); looked-up names reuse `useRecentCharacters` (one store for every caller, like
  `usePlayerSettings`: both are built on `lib/platform/createStoredValue.ts` + `createStoredListeners.ts`).
- **Goal planner** (`/wow-forever/goal-planner`, `?g=tailoring.40.300~cooking.0.300` `&r=tailoring:3914`, saved to
  localStorage when there's no link): profession goals (skill now prefilled from that guide's saved skill,
  goal = 75/150/225/300) + recipe goals (Recipes-page keys) become ONE plan (`lib/goalPlanner/buildGoalPlan.ts`,
  generic over a `TravelModel` so tests use a fake grid). Each crafting profession reuses `pricedRoute` with
  automatic AH prices (never typed) clipped to the goal; Cooking reuses `COOKING_ROUTE` and has no counts.
  Rank trainers come from the rank data; trainer-taught recipes hang on the last training visit at or below
  their skill (`assignTaught`), never on book/quest ranks. Stops are grouped into trips by rank threshold
  (`relativePhase`) and each trip is ordered greedy nearest-next by World Map travel (`orderStops`,
  `stopTravel`, faction-aware); the AH stop is one upfront trip. Shopping is merged across professions
  (`combinedShopping`). Every stop links Route there (`routeThereHref`, from = previous stop). Not modelled:
  disenchanting for Enchanting mats, known Cooking recipes. The food data the plan reads loads through
  `loadGoalFoodData` (an `import()`, so phone route files never reach it). The phone screen
  (`mobile/src/features/wow/goalPlanner/`) reads the same hooks and plan; its stops say Route there (`routeThereHref`,
  the same link as the website's), which opens the phone's Directions. Text for the plan's rows and notes lives
  in `lib/goalPlanner/planRowText.ts`, `planNoteIsWarning.ts` and `planSummary.ts`, shared by web and phone.
  Tests: `wowGoalPlanner.test.ts`, `e2e/mocked/wow-forever-goal-planner.spec.ts`, mobile `wowGoalPlanner.test.tsx`.
- Node gathering routes (Mining, Herbalism) render as one card per skill band (`GatheringBandRoute`): the
  band's nodes (`gather` on the route step, checked by `wowGatheringRouteBands.test.ts`), the skill each needs,
  and `bandZones` from the Classic spawn counts, open for the band you're in. Zones rank by the spawns of what you
  can gather at your skill in the band (else at the band's first skill), grey and rare nodes not counting while a
  better one is open (`spawnPool` nodes, which share spawn points, count once); ones above your own skill are marked
  "(needs N)", the rest show "(N)". Worth skill = orange/yellow (open non-grey only when none is). Each zone also
  carries the profession's total spawns there (`totalCount`, from ALL nodes, `bandZones` takes them as `allNodes`) and
  the part pickable at the ranked skill (`pickableCount`); zones where under `MIN_PICKABLE_SHARE` of spawns can be
  picked rank after the rest and say "N of M spawns here need more skill than S" (`rankZones` does the same for
  "Right now"). The in-game addon's `NodeZones` doesn't do this yet (its data holds only each node's top zones). The written `materials` text still
  feeds the phone app, the professions addon and the web table shown before the data loads.
- **Gathering guides** (`?p=mining|herbalism|skinning`, `&skill=N`; the picker's Gathering group,
  `isGatheringProfession`): `components/gathering/GatheringGuideView.tsx`
  switches on the guide's `kind` (`GatheringGuide` = `NodeGatheringGuide` |
  `MobGatheringGuide`); both share `GatheringGuideLayout` + `useGatheringLoad`.
  **Skinning** is the `mobs` kind: "What can I skin right now?" = beast levels
  `[max(1, cap−5), cap]`, cap = min(Classic max skinnable level, your level + 2)
  (`gathering/skinLevels`, `skinBand`, `rankSkinningZones`; `wowSkinning.test.ts`),
  2–3 zones off hostile ground with each beast's densest pack + Directions, and a
  leather-by-level table. Its data is `crafting/classic/skinning.json` (cmangos,
  GENERATED by `build.py` via `wow_food/skinning_sources.py`). Never state a
  tagging rule or gathering perks. Node guides, in
  this order — "What can I mine right now?" (skill box, a capped banner at
  75/150/225 naming the nearest trainer, the orange/yellow nodes + next unlock,
  2–3 zones ranked by Forever's `zones.json` levels with Directions; zones above
  you go last), Get started, route, Forever changes, then the collapsed node
  table and smelting. Pure logic in `gathering/` (`nodeColors`, `gatherNow`,
  `rankZones`, `rankCaps`, `nearestTrainer`; `wowGathering.test.ts`). A node's
  required skill is the Forever `Lock` skill on its `objectSpots` (a node with
  none throws); yellow/green/grey offsets, ranks, spawns and trainer spots are
  Classic and labelled so. Each row's chip says what it rests on
  (`ForeverChange.basis` → `confidenceProvenance`: a beta report is
  Unconfirmed, a Classic route or rule is Classic data). A new gathering profession = a key in `GATHERING_PROFESSION`,
  an option in `GATHERING_GROUP` and a `GATHERING_GUIDES` entry
  (`data/professions/gathering/`); its trainers join the World Map trainer test
  automatically. The skill shares `mga.wowForever.professions.skill.v1`.
- Making gold (`/wow-forever/gold`, `?band=1-20|20-40|40-60|all`, seeded from
  the World Map's saved level) is hand-written advice in `data/gold/goldTips.ts`:
  each tip is `classic` (Classic data badge), `forever` (published for
  Forever — Official) or `unknown` (Unconfirmed; client-only facts stay here,
  worded "the Forever client …"; `goldProvenance`). The tips never state gold amounts — a test fails on any
  "N gold/silver" in them; farm spots are ranked by
  `auctionGoldPerHour` (cloth / leather at auction after the cut when above vendor; greens not counted;
  vendor prices until prices load). The "Ask" chat's gold tool still uses vendor prices. Class tips follow the saved World Map class; the page's Class picker saves to it. Its checklist has its own
  key (`mga.wowForever.gold.checklist.v1`).
  **Gold from herbs** (`#herbs`, `GoldHerbsSection`; the Herbalism guide links to it via `NodeGatheringGuide.goldHref`):
  `gold/herbGold.ts` `herbGoldRows` takes the Herbalism guide's resolved nodes (`HERBALISM_GUIDE`, `loadGatheringData`) and ranks the
  herbs you can open at your skill (`useCraftingSkill("herbalism")`, shared with the guide) by the auction-house market value of ONE
  herb (`useAuctionPrices`, never typed), each with its densest safe zone (own faction's ground, no zone whose lowest mobs are over
  `ZONE_LEVEL_SLACK` above your level — `gathering/zoneAboveYou`, shared with `rankZones` — and at least `MIN_ZONE_SPAWNS` spawns),
  subzone, coordinates, Directions and the next two zones. A herb nobody sells is labelled "no auction price" and sorts last, never 0;
  rare nodes (Black Lotus) are no farm target. Each row has a `verdict` (worth / cheap / unpriced; null when prices failed): worth = at
  least `WORTH_FARMING_MIN_SHARE` of the best listed herb AND `WORTH_FARMING_MIN_COPPER`; cheap rows are dimmed with "Not worth the trip",
  never hidden; `herbGoldSummary` / `herbSharedZones` feed the Look for / Skip line and the zones where 2+ worth herbs overlap. There is NO gold-an-hour figure on purpose: Classic's data has spawn counts but no herb
  respawn times. Forever-only herbs and zones are not known yet. Tests: `wowHerbGold.test.ts`, `wowGoldHerbs.test.tsx`,
  `e2e/mocked/wow-forever-gold-herbs.spec.ts`.
- **Auction-house prices** (`GET /api/wow/prices?server=pvp&faction=alliance|horde|neutral`,
  public, both modes; no server = `pvp`, no faction = Alliance, an unmapped
  server or unknown faction = 422) are the real in-game auction houses, **one
  house at a time**, from Blizzard's Game Data API — the only price source
  (migration 0052 dropped the old one and emptied the tables). **US only**
  (operator decision 2026-11-08): no region param, an old `?region=` is
  ignored. Flow (`app/services/wow/prices/`, constants in
  `app/core/wow_prices.py`): a client-credentials token
  (`BLIZZARD_CLIENT_ID` / `BLIZZARD_CLIENT_SECRET` — never log them) → the
  ruleset's auction-house index (`namespace=dynamic-forever-us`, every
  ruleset lists the same houses; a house's name gives its faction,
  `HOUSE_NAME_FACTIONS`, Blackwater = `neutral`) → each **mapped** house's
  listings + `/commodities`. **Each house is its own server market — never
  pool houses** (Blue Pearl was ~31s on one Alliance house and ~40s on
  another). The index comes in triples (alliance, horde, neutral):
  110/113/116, 111/114/117, 112/115/118, 119/120/121, 123/124/125, with no
  server names. `PRICE_SERVER_HOUSES` maps a server to its triple — only
  `pvp` → 110/113/116 is mapped (verified in game 2026-11-09: Blue Pearl
  ~40s, Stonescale Eel ~4s on PvP Alliance). The other triples are
  **UNMAPPED**: never fetch, serve or label them on a guess. **To map a
  server:** the operator reads an item's price on that server in game, runs
  `python -m app.cli wow-house-prices <item id>` (e.g. 4611 Blue Pearl,
  13422 Stonescale Eel — it lists every house's cheapest listing and 10%
  value, mapped or not), picks the triple that matches, then adds the key
  to `PRICE_SERVER_HOUSES` and `PriceServer` (backend) and to
  `PRICE_SERVERS` / `PRICE_SERVER_LABEL` / `PriceServer` (frontend
  `data/priceServers.ts`, `types/priceServer.ts`). No migration: the feed
  is keyed by house id. Once two servers are mapped, add a server picker.
  Only aggregates are stored, per item: `market_value` = the unit price
  below which the cheapest 10% of the listed units sit
  (`MARKET_VALUE_QUANTILE`; one troll listing can't move it — **the price to
  show**), `min_buyout`, `quantity`, `listing_count`. Tables `wow_price_feed`
  (one per game × region × `house_id`, with its `faction`:
  `source_updated_at` = Blizzard's snapshot of that house, `fetched_at`,
  last error) and `wow_item_price` (copper). The
  scheduler job `refresh_wow_prices` runs every
  `WOW_PRICE_REFRESH_INTERVAL_HOURS` (default 3) and once at boot, with a
  switch of its own (`WOW_PRICE_REFRESH_ENABLED`, default true) — serve-only
  prod runs `SCHEDULER_ENABLED=false`, which turns off only the source jobs
  (sync, download cleanup, raid reminders), never the prices. Production with
  it on refuses to boot without the Blizzard credentials
  (`check_blizzard_prices_configured`). A refresh is all-or-nothing per
  house: a failed call, a house that suddenly has no listings, or a mapped
  house the index lists under another faction (or not at all) keeps the
  stored set, records the error on the feed and logs a WARNING with
  Blizzard's HTTP status and error code. A per-game advisory lock makes an
  overlapping run (scheduler + CLI) skip. `python -m app.cli refresh-wow-prices`
  does it by hand. The response is columnar (`columns` = `item_id`,
  `market_value`, `min_buyout`, `quantity`, `listings`, `name`), carries
  `server` + `faction`, with a per-house ETag and `max-age=600`. No rows =
  no prices yet, never "free". Any page showing a price says whose house it
  is: "Prices from Blizzard (PvP · Alliance AH, US) · updated X".
- **Macros** (`/wow-forever/macros`, `pages/WowMacrosPage.tsx`): how-to, then "Hover-cast macros
  (mouseover)" (three templates in `data/macros/macroTemplates.ts`, filled live
  from a "Your spell name" box by `lib/macros/macroTemplates.ts`; empty =
  `Spell Name`), then "Tag a mob first" (`components/macros/TagMacroSection.tsx`,
  `#tag` jumps there via `hooks/useScrollToHashOnLoad.ts`, linked at the top):
  paste mob names (one per line, max 5, `lib/macros/tagMacro.ts` `parseMobNames`)
  → `#showtooltip` + `/cleartarget` + `/targetexact` per name + `/stopmacro
  [noexists][dead]` + optional skull (`SetRaidTarget`) + `/cast` (default
  Corruption, editable); warns past 255 characters. Then ready-made macros for every class. Data in
  `data/macros/`: `hoverCastMacros.ts` (template + spell, every class) and
  `warlockMacros.ts` (hand-written). `lib/macros/macroCatalog.ts` groups them
  by class then kind (`macroKinds.ts`, hover cast always first). Class picker:
  `?class=` wins, else `mga.wowForever.macros.class.v1`, else all classes
  (`hooks/useMacroClassFilter.ts`). The old `/wow-forever/warlock-macros`
  redirects to `/wow-forever/macros?class=warlock`. A macro that names a
  player by surname uses `/run SendChatMessage(... GetUnitName("target",true)
  ...)` (`%t` may give only the first name), marked unconfirmed `fullName`.
  `wowMacros.test.ts` checks every macro's spell/item names against
  `data/macros/macroNames.json`, **GENERATED** by
  `python -m scripts.wow_macros.build` (each class's talent-tree skill lines,
  owner checked by `SkillRaceClassInfo.ClassMask`, Warlock pet lines, the
  wand's `Shoot`, Healthstone/Soulstone items and healing potions; re-pinned
  by `wow_refresh`). Trainer spells only — no talents. Max 255 chars per
  macro. Syntax Forever may not support (`@focus`, `/castsequence`,
  `/stopcasting`, pet `/cast`, `!` keep-on, `[mod:]`, `[nopet]`, `%t` in chat)
  carries an `unconfirmed` tag and the Unconfirmed badge — never claim in-game
  testing. Forever renamed Curses to Banes (no Curse of Agony). No addon, no
  Wowhead links.
- Class/spec ids in `data/classes.ts` are the stable key for anything
  class-shaped (stat weights, compare settings, a future BiS page). Never rename.
- **Scoring lives in the frontend** (`scoring/`), deterministic and unit-tested.
  Level 60 weights: Pawn's Classic Era scales (HawsJon) in
  `data/weights/pawnClassicWeights.ts` — the header cites the source commit.
  Leveling: documented heuristic in `levelingWeights.ts`. Stats a spec has no
  weight for are shown as "not scored", never silently 0.
  **PvE never scores resistance** (operator, 2026-12-14): it only matters in specific fights.
  `resolveWeights` drops `RESISTANCE_STATS` (`scoring/withoutResistance.ts`) unless its mode is PvP, the
  MGA Loot data does the same, and the addon counts the client's resistance stats 0. PvP (Help each other's
  PvP chips, the Warlock PvP build) still counts it. Compare lists it as not scored; the By stat search and
  raid resistance gear rank by it. Read Pawn weights through `resolveWeights`, never the table directly.
- Pasted tooltip text is parsed in the browser (`parsing/`), so compare works
  signed out and in the serve-only deployment.
- Screenshot reading calls `POST /api/wow/items/extract` (Claude tool-use, nothing
  stored). It is PUBLIC and mounted in BOTH modes (serve-only prod included),
  gated in order by: availability (503 `item_reader_unavailable` when
  `ANTHROPIC_API_KEY` is unset, `WOW_EXTRACT_DAILY_CAP<=0`, or — serve-only /
  production — `TURNSTILE_SECRET_KEY` is unset) → per-IP limit (20/h) →
  shared Turnstile dependency (`X-Turnstile-Token`) → input validation →
  durable global daily cap (`daily_usage_counters`, platform_shared
  `try_consume_daily_quota`; 429 `item_reader_daily_limit_reached`). No boot
  guard — an unconfigured reader degrades to 503 and the UI to manual entry.
  The frontend only offers it in serve-only builds when `VITE_TURNSTILE_SITE_KEY`
  is baked into the bundle (GitHub Actions variable
  `MYGAMINGASSISTANT_VITE_TURNSTILE_SITE_KEY`).
- The reader's tool call transcribes the tooltip first (`tooltip_lines`, stopping
  at the game's "If you replace this item" comparison); `item_response_mapper`
  drops any stat whose number isn't on those lines, with a warning. The UI
  (`ScreenshotReader`) takes a screenshot by a "Paste screenshot" button
  (Clipboard API), Ctrl+V in the focused box, file or drop — and keeps the
  image on screen before and after reading so it can be checked.
- Stat keys / slots / qualities exist on both sides —
  `tests/test_wow_stat_keys_parity.py` fails CI on drift.
- **"Search by name"** (the default input tab) searches
  `data/items/items.json`, **GENERATED** by `python -m scripts.wow_items.build`
  (from `backend/`; never hand-edit) from the Forever client's ItemSparse
  (uncommon+ items with stats). **Most Forever items exist only as server
  hotfixes** (the client file has ~19k of ~32k item rows; Hand of Justice and
  most Classic gear aren't in it), so `wow_items/forever_items.py` layers the
  client file, wago.tools' hotfix export (`useHotfixes=1`) and the operator's
  own client cache `DBCache.bin` (`hotfix_cache.py` + `dbd.py`, decoded with
  WoWDBDefs; the cache wins, being the server's newest answer. Inside the cache a real hotfix push outranks any
  on-demand reply (their ids, 0x1000000 + record id, say nothing about age), a removal push beats a reply, and a
  push beats a reply even one fetched later; entries numbered -1 rank like replies. Known limit: a server correction
  fetched after a hotfix isn't seen until the next real push or a refreshed cache). Items and gear
  builds take `--hotfix-cache` / `WOW_FOREVER_HOTFIX_CACHE` and stop when it's
  missing. Items no client has seen yet stay out; never fill them from the
  Classic Era client (Forever re-itemized). Stats = `RandPropPoints[ilvl].<Quality>F_<slot>
  × StatPercentEditor / 10000` (round half up); armor = ItemArmorTotal ×
  ArmorLocation × ItemArmorQuality (+ QualityModifier; shields from
  ItemArmorShield); weapon damage = the ItemDamage* table's DPS × speed,
  spread by `DmgVariance`. Damage is left blank (`damageUnknown`, "enter it from your
  tooltip") for caster weapons (`Flags_4 & 0x100`), legendaries and non-wand
  weapons with spell stats — the formula is wrong for those. Random-suffix
  items (`classic/randomSuffixItems.json`, cmangos GPL — keep LICENSE +
  README) have no stats in the list and say so. Client stat ids map in
  `scripts/wow_items/client_ids.py`; unmapped ones count as "other effects".
  `tests/test_wow_items_generator.py` pins items checked against Forever
  tooltips — a failing pin means the client changed. The file is fetched as a
  same-origin asset (`?url` in `web/webPlatform.ts`; `lib/clientItemsLoader.ts`, one
  load shared by every card) so it works in the Discord Activity; a picked item keeps its
  game-file numbers as `origin.baseline`, so edits are marked and can be reset.

#### Hub (`/wow-forever`, "Overview")

- Under the header: "Game data: patch 1.60.1 (build 70790) · updated <date>" from
  `data/dataRefresh.json`, **written by `wow_refresh apply`** (never by hand; a
  backend test checks its build matches `sources.WAGO_BUILD`).
- **What's new on this site** (`data/whatsNew.json`, typed by `whatsNew.ts`; hand-written, newest first,
  date = the day it merged): the latest `WHATS_NEW_HUB_COUNT` (5) + "Show all".
  Add an entry in the same PR as any player-visible change. An entry's `to` path
  (query dropped) must be the hub or a hub tile — that page gets the dot.
- **Update dots** on hub tiles and their left-nav items (`NavItem.dotLabel` in
  `@platform/ui`): a page with an entry the browser hasn't seen. Seen entries
  (by `entryKey` = date + title, never by time, so a same-day ship still dots)
  live in `mga.wowForever.pageVisits.v1` (`lib/whatsNew/pageVisitStore.ts`,
  one `useSyncExternalStore` source for nav + tiles, re-read before each write
  and reloaded on the `storage` event so tabs never undo each other; pure logic
  in `lib/whatsNew/updateDots.ts`). `RootLayout` records each visit
  (`useRecordWowPageVisit`), which clears that page's dot; the first-ever visit
  marks every current entry seen, so new players see no dots. Tiles use the left nav's icons
  (`web/featureIcons.ts`, `WowFeatureIcon`). Tests: `wowWhatsNew.test.ts`,
  `wowForeverLanding.test.tsx`, `e2e/mocked/wow-forever-whats-new.spec.ts`.
- **Menu groups**: every registry feature has a `category`, one of the entry's ordered
  `categories` (`FeatureCategory`: id, title, icon — You (topdeadcenter first, operator's
  choice 2026-11-14), Start here, World, Class, Gear, Gold & crafting, Realm). The registry lists features grouped, in category order, and that
  order is the nav order. `RootLayout.buildWowNavSections` emits one `NavSection` per category
  (Overview leads the entry's `overviewCategory`, Start here — not simply the first group); the shared shells render each section under an `<h2>` heading (a
  divider on the collapsed rail), never an `aria-label`: a section named "Class" would clash with
  every page's Class picker (`getByLabel("Class")`). The hub groups its tiles the same way
  (`WowFeatureGroup`, icon heading), the phone's way to every page beyond the 5 bottom-nav items.
  A new page needs a `category`. Tests: `wowNavSection.test.ts` (category contract + order),
  `wowForeverLanding.test.tsx`, `e2e/mocked/wow-forever-nav.spec.ts`.

#### Best gear (`/wow-forever/gear`)

- Top `TOP_ITEMS_PER_SLOT` (3) items per slot card for class + spec + level:
  "While leveling" (what you can wear now + the next upgrade and its level)
  and "Level 60 (pre-raid)". Settings live in the URL (`?class&spec&lvl&faction&view&pvp`;
  `view` pushes history, the rest replace) and `mga.wowForever.gear.settings.v1`;
  first visit seeds class/level/faction from the World Map player. Never
  assert one "correct" spec — the player picks it.
- Items carry hit / crit / haste / dodge / parry / block as ratings and the weights price percents:
  `data/combatRatings.ts` (client `combatratings.txt`, the same at every level) with `scoring/ratings.ts`
  converts, and a plain hit / crit / haste is worth the better of the melee and spell weight. Expertise and
  defense rating have no confirmed unit and stay unscored.
- Scoring reuses `scoring/` (`resolveWeights` + `scoreItem`); proficiencies
  are `data/gear/classProficiencies.ts` (Classic: armor, heavy armor at 40,
  shields, dual wield level). Ranking is `gear/rankGear.ts` (pure, tested in
  `wowGearRanking.test.ts`). **Close rule** (`CLOSE_SCORE_PCT` = 3): a
  known-source item ranks above a no-source one unless the unknown one
  scores more than 3% higher. The next upgrade is the soonest item scoring more
  than 3% above the highest score wearable now (no percent on an empty card). Level-60 epics with no known source go in a
  separate "may be raid loot" disclosure, not the top 3.
- **Data is GENERATED** — `python -m scripts.wow_gear.build` (from `backend/`,
  last in `wow_refresh`) writes `data/gear/gearFacts.json` (Forever client:
  crafted-by + skill, required skill/reputation, BoP, "Premier" PvP, era
  leftovers, deprecated items, and `equipStats` — flat stats an Equip spell adds,
  copied from `lootAddon/itemEffects.json` and added to the item's stats before
  scoring, e.g. the Royal Seal of Eldre'Thalas' spell power) and `data/gear/classic/gearSources.json`
  (cmangos GPL — keep LICENSE + README: quest rewards with level/side/class,
  dungeon boss drops, dungeon level ranges, `raidOnly`, `pvp`, `vendorSide`). The Forever
  client has **no JournalEncounterItem**, so boss drops are Classic data only. A quest the Forever
  client doesn't list has a sixth column, `false` (`wow_quests/page_ids.py`): `candidates` drops the unlisted ones
  (`isUnlistedQuest`, the pre-raid plan's rule), so an item only such a quest gives is never ranked.
- Source chips: "Crafted", "Quest", "Boss drop", "Source unknown", each followed by
  its provenance badge (`gearSourceProvenance`: crafted = Game files, quest / drop
  = Classic data, unknown = none). Filters: deprecated/test
  items, random-suffix items, `raidOnly` (raid/world-boss loot, quests gated
  by raid items or the raid reputations `RAID_REPUTATIONS` in
  `wow_gear/raid_gate.py` — Zandalar Tribe, Brood of Nozdormu; crafts whose every
  recipe needs a raid-only reagent or pattern — Flarecore, Bloodvine, Frozen Rune
  gear. A herb, ore or chest counts as raid-only when every placed one stands in a
  raid, like the Zul'Gurub herbs that give Bloodvine), PvP unless
  the PvP box is ticked (honor rank, battleground reputation, BG-vendor
  conditions), other-faction / other-class quests.
- **The other side's gear is never ranked** (Best gear, pre-BiS, BiS lists,
  vendors, auction picks all go through `candidates`). Two fields carry the lock:
  `gearFacts.side` (race mask, the reputation's side from `reputationRewards.json`,
  else the rank in a PvP item's name, `rank_side`) and `gearSources.vendorSide`
  (bind-on-pickup gear one side's vendors or battleground reputation gate, not
  also dropped, crafted or rewarded). `wowFactionLockedPicks.test.ts` checks
  every class, spec and faction against `reputationGroups.json` and rank names.
- Banner: pre-raid phase, raids open `RAIDS_OPEN_LABEL`, Classic Pawn weights,
  Forever stats / hit cap unpublished, ranking approximate; drop rates and
  set bonuses are never shown. `PUBLISHED_LIST` (LFCarry) is linked with its
  checked date — never copied into our data. Item names link to our own item
  page (`/wow-forever/items/:id`); the app never links to Wowhead (operator rule).
- **My lists** (`?view=mine`, the third view; no hub tile): player-made BiS
  lists, browser-only — localStorage `mga.wowForever.gear.bisLists.v1`
  (`hooks/useBisLists.ts`, pure reducer `lib/bisLists/bisListsReducer.ts`,
  stored value re-validated list by list in `parseStoredBisLists.ts`, rows
  tidied by `tidyBisListItems.ts`; nothing is written until something
  changes; another tab's save is loaded via the `storage` event and never
  written back). The Faction toggle ("Quest sources for") is Best gear's own
  `faction` setting — it drives source lines and recommended picks, and
  keeps a share link open. 18 rows (`data/bisLists/bisSlots.ts`:
  two rings, two trinkets; a two-hander clears both hands and vice versa,
  `placeBisItem.ts`); a class's rows follow `groupUsable` (no relics in
  `items.json`, so Paladin/Druid/Shaman have no ranged row). Phases are
  generic (Leveling / Pre-raid / Raid) — never raid names. "Start from
  recommended" = the Best gear top picks (`startingBisItems.ts`; a Raid list
  starts from pre-raid). Per-row "I have it" ticks; no score total, no
  unique-equipped check (no flag in the data). Picking reuses the compare
  search: `components/compare/ItemSearchBox.tsx` (shared with
  `ItemSearchPanel`) with a `slotLimit` / `fits` filter (`fitsBisSlot`).
  The footnote links to the Dungeon Quests addon card, whose download packs
  the lists in (see the MGA Dungeon Quests addon section).
- **Share links** carry the whole list in the URL fragment, never a server:
  `#list=1~<class>~<spec>~<phase>~<slot>:<id>,…~<name>`
  (`lib/bisLists/bisListFragment.ts`; name percent-encoded incl. `~!'()*`;
  one layer of an app's escaping is undone: separators sent as `%7E`, or a
  `%` before the name field — a link we made never has one there). Links
  point at `window.location.origin`, or `MGA_SITE_URL` inside the Discord
  Activity (`web/shareOrigin.ts`, shared with the World Map's share link). Decoding is strict: >1200
  chars, wrong version, unknown class or field count → "This list link
  doesn't work"; unknown slots / malformed ids ignored; then
  `checkSharedList.ts` drops ids not in `items.json` or not wearable in that
  row and says how many. A link opens read-only with "Save to my lists".
  Bump the version (and keep decoding v1) for any format change. Tests:
  `wowBisLists.test.ts`, `wowBisListsView.test.tsx`,
  `e2e/mocked/wow-forever-gear-lists.spec.ts`.
- Phone: `mobile/src/features/wow/gear/GearScreen.tsx` (route `gear`) with the two tables only ("While leveling",
  "Level 60 (pre-raid)"); "My lists" (your own lists to edit and share) is not on the phone yet. The ranking
  (`useGearPageRanking`), the status line (`gearStatusMessage`) and the words (`GEAR_COPY`) are shared with the web page through
  `api-client`; the settings card and slot cards are the ones Playstyle builds uses, and `useGearSettings` keeps the settings
  in the phone's own storage under the website's key. The note's Pre-raid BiS plan line links to that screen.
  Tests: `mobile/__tests__/wowGear.test.tsx`, `wowGearWithoutBigData.test.ts`, `wowGearStatus.test.ts` (api-client).

#### Playstyle builds (`/wow-forever/builds`, `/wow-forever/builds/:style`)

- Pick a playstyle (`data/builds/playstyles.ts`: Tankiest, My spec; Warlock also
  Drain tank and PvP; By stat with `?stat=`) and get talents, "Where to go" and
  every slot's top 3. Frontend only: Best gear's ranking with an `ItemScorer`
  (`lib/builds/playstyleScorer.ts`) and its settings, data and PvP toggle.
- The weights are our rules of thumb (`data/builds/playstyleWeights.ts`) and the
  page says so. "Harder to kill", never a promise that cloth can tank.
- "Where to go" (`lib/builds/shoppingList.ts`) lists each slot's best items there
  is a known way to get (item page data, `lib/builds/itemPlace.ts`), grouped by
  place, and names a higher-ranked item it passed over because nothing says
  where it comes from. Each ranked item's "Where to get it" is the item page's
  own "How to get it".
- Talent builds are Warlock only (`data/builds/warlockTalentBuilds.ts`, our
  suggestion, Unconfirmed). `wowBuildsTalentPlan.test.ts` fails when a talent
  refresh makes one illegal. We write no Warlock damage build: link the dated
  guide. Other combinations say we have no build.
- Tests: `wowBuildsScoring.test.ts`, `wowBuildsTalentPlan.test.ts`,
  `e2e/mocked/wow-forever-builds.spec.ts`.
- Phone: `mobile/src/features/wow/builds/` (`BuildsScreen`, both routes re-export it) with the gear cards in
  `features/wow/gear/` (the Best gear screen uses them too). Copy, hooks and logic are shared with the web page
  through `api-client` (`BUILDS_COPY`, `GEAR_COPY`, `useBuildRanking`, `useBuildTalents`, `gearSettingsBase`). The route's
  `:style` only sets the first pick: a phone has no address to share, so choosing another playstyle does not rewrite
  the route, and the choice is remembered (`rememberPlaystyle`). Its menu icon is set in `PHONE_WOW_ICON_NAMES` (Shield, as Trainers do),
  because the registry's Crosshair is Rares'. The footnote's "item facts checked against" line loads
  `data/verification/items.json` (43 KB, in the bundled-data ledger) after the screen opens (`useItemCheck`). Tests: `wowBuilds.test.tsx`,
  `wowBuildsWithoutBigData.test.ts`, `wowBuildsShared.test.ts` (api-client).

#### Item pages (`/wow-forever/items/:id`)

- What an item is and how to get it: header (icon, quality-coloured name,
  slot/type, item level, required level), an in-game-style tooltip block, then
  "How to get it", most practical first (`lib/itemPages/itemSourceSections.ts`):
  vendors, quests your faction can do, dungeon drops, crafted, open-world drops,
  containers, other-faction quests, raid drops (raids open `RAIDS_OPEN_LABEL`).
  Every Classic section carries a Classic data badge; recipes are Game files
  (`itemSectionProvenance`). Directions go to
  `/wow-forever/map?to=pt:...&dir=1` (vendors, mobs, quest givers, dungeon doors).
  Item names on Best gear and Item Compare link here (`ItemNameLink`, router
  state `{ from }` so Back returns to that page).
- **Crafted auction prices** (`CraftedPrices`, under each recipe in `CraftedByList`):
  each material's price (`ItemCountList priced`), one craft's materials
  (`prices/materialsCost.ts`, also the food pages' Buy or cook), the item's own
  price and "Cheaper to craft / buy" for what one craft makes (`makes.count`),
  and the pattern's price when an item teaches it. Bind-on-pickup and quest
  items never sell (`isAuctionable`), so they get no buy row or verdict. One
  `PriceStatus` line tops the Crafted list.
- **Item tooltip** (`ItemNameLink` → `ItemTooltip`, `hooks/useHoverTooltip.ts`):
  mouse hover (150 ms) or keyboard focus (`:focus-visible`) shows
  `ItemStatsBlock` in a `<body>` portal placed by `@floating-ui/react-dom`
  (above, flipped below at the edge); leave / blur / Escape hide it. Touch and
  clicks never open it — a tap only navigates. Data: the page's in-memory
  `ClientItem` when it has one (pass `item` — Best gear, BiS lists, Compare's
  picked item, the item finder), else only the item's Forever shard
  (`lib/itemPages/itemTooltipLoader.ts`, cached per shard). No vendor price in
  the tooltip; the bind line's place is held while the shard loads.
  **Recipe items** (Pattern / Plans / Formula the Forever item files lack, e.g. 14488):
  when the shard has no row, the loader also reads the generated
  `data/professions/crafting/recipeItems.json` (`loadRecipeItemRecord.ts` + `decodeRecipeItem.ts`;
  no crafting file is read) and the tooltip (`RecipeItemTooltipBody`) shows bind (`learn.bop`), "Requires
  <Profession> (skill)" (Classic-estimated skills say "about" + the Classic badge),
  "Use: Teaches you how to make X", the made item's Forever stats block, then the
  reagents. Non-recipe missing items keep "No stats for this item…". Every
  `ItemNameLink` benefits (one seam: `itemTooltipLoader`). Tests:
  `wowRecipeItemTooltip.test.tsx`, `e2e/mocked/wow-forever-recipe-item-tooltip.spec.ts`.
- A Classic item no Forever client has shown yet (`classic/unseen.json`) says
  so — never "doesn't exist" — and an unknown id says "not found"; both offer
  the compare page's name search (`ItemFinder`, `searchItems`).
- **Data is GENERATED** — `python -m scripts.wow_item_pages.build
  --hotfix-cache <DBCache.bin>` (from `backend/`, after the World Map,
  Professions and Items builds). Shard = `id % 64` (`SHARD_COUNT` in
  `shards.py` = `ITEM_PAGE_SHARD_COUNT`; a test pins both). A page lazy-loads
  ONE Forever shard (`data/items/pages/NN.json`: the `items.json` row, bind,
  vendor price, crafted-by from the crafting JSON) and ONE Classic shard
  (`data/items/pages/classic/NN.json`, cmangos GPL — keep LICENSE + README:
  vendors, quests with level/class, open-world drops, dungeon/raid drops,
  containers) through a written-out `import()` map (`data/itemPages/itemPageShards.ts`; a new
  shard file needs a line there, and `wowJsonFileMaps.test.ts` checks the list);
  never import a shard statically. Drop chances follow cmangos loot rules
  (`loot_chances.py`, checked against mangos-classic `LootMgr.cpp`: a group's
  explicit rows, quest rows and references included, are tried in random order
  against one 0-100 roll, so a group over 100% is averaged over every order
  exactly; equal (chance 0) rows share what's left; a reference rolls its chance
  once, then `maxcount` times inside; rows the server skips at load count for
  nothing. A reference ≥10 creatures share is a "world drop" with a level range).
  `tests/test_wow_item_pages_generator.py`, `src/__tests__/wowItemPage*.test.ts(x)`,
  `e2e/mocked/wow-forever-item-page.spec.ts`.

#### Item browser (`/wow-forever/items`)

- `pages/WowItemsPage.tsx` + `components/itemBrowser/`: every item in
  `items.json` — "the items the Forever game files have shown so far", never
  "all items"; a missing item is "not seen yet", never "removed". Name search
  (every word, any order; one-letter-off only when no name matches at all — a name the chips hide
  still counts, so a chip never swaps in near misses; reusing
  `lib/itemSearch.ts`), chips with counts for quality, item class (Armor /
  Weapons / Shields & off-hands / Jewelry & trinkets / Cloaks / Other — by
  slot, so a cloak is never Cloth; a Shield-type off hand is a shield), slot,
  armor / weapon type and "Changed" / "New in Forever", plus required / item
  level ranges. Sort: item level (default) or required level high→low, name
  A→Z; a new sort starts in its own direction. List / Grid. `ITEM_BROWSER_PAGE_SIZE`
  (60) rows per "Show more" — no virtualisation library; the open page count is
  `?pages` so Back from an item keeps the spot, and a new search / filter / sort resets it.
  Level boxes clamp to their ends (never silently drop an out-of-range number). On a phone the filters
  fold behind one "Filters (n)" button.
- Everything is the URL (`?q&quality&class&slot&type&change&rmin&rmax&imin&imax&sort&dir&view&pages`,
  replace history, defaults left out; `hooks/useItemBrowserQuery.ts` on
  `useWowSearchParams`, pure `lib/itemBrowser/itemBrowserParams.ts`).
  Filtering / chip counts are `lib/itemBrowser/filterItems.ts` (a chip counts
  with every other group applied but not its own), sorting `sortItems.ts`
  (ties by name, then id). Rows link through `ItemNameLink` (tooltip; the item
  page's Back reads "Back to Items" and returns to the same search). An item
  page counts as the Items tile for update dots.
- "Changed in Forever" compares only what the Changes feed compares (name,
  quality, ilvl, required level, armor, weapon damage / speed, main stats —
  not equip effects), so no mark ≠ unchanged; "New" = not in the Classic Era
  game files. Tagged Game files (`ItemBrowserNote`). No drop sources, BiS or
  scores here — that's the item page and Best gear.
- **Index is GENERATED** — `python -m scripts.wow_item_pages.index` (from
  `backend/`, in `wow_refresh` right after the Changes build, which it reads)
  writes `data/items/itemIndex.json` from `items.json` +
  `data/changes/items.json` / `itemsNew.json`: one row per item
  (`[id, name, quality, slot, type, ilvl, req, change]`, enums as positions in
  the header lists; ~106 KB gzipped). It's its own lazy chunk
  (`lib/itemBrowser/loadItemIndex.ts`), decoded by `decodeItemIndex.ts`; never
  import the item-page shards for the list. Tests:
  `tests/test_wow_item_index_generator.py`, `src/__tests__/wowItemBrowser.test.ts`,
  `e2e/mocked/wow-forever-item-browser.spec.ts`.

#### Dungeon pages (`/wow-forever/dungeons`, `/wow-forever/dungeons/:slug`)

- Index (lowest level first) and one page per dungeon, in this order:
  - **When you can go** (`DungeonWhen`, one `DungeonFactRow` + badge per
    fact): recommended level (Forever LFGDungeons → ContentTuning, Game
    files), lowest level to go in (cmangos `areatrigger_teleport.required_level`,
    **Classic data** — never Game files), group size (Forever `Map.MaxPlayers`,
    Game files; hidden when unknown), key or attunement to go in (Classic
    `areatrigger_teleport` item/quest — no Classic 5-player dungeon has one)
    and, when there are any, the keys the interior's locked doors take
    (`classicInteriors.json` doors, Classic data). Never write "no locked
    doors": the door data isn't complete (UBRS's Seal of Ascension is missing).
  - **Where it is** (`DungeonLocation`): per zone, zone · sub-zone, "Show
    entrance on the World Map" (`/wow-forever/map?m=<zone>`), the nearest
    flight master per faction (own or neutral, same continent, straight-line
    yards from the zone's first door — `lib/dungeons/nearestFlightPaths.ts`,
    `travel.json`, Game files), then each door (`DungeonDoorRow`: its wing or
    "Entrance", coords, "Directions to …" = `directionsHref` →
    `/wow-forever/map?to=pt:...&dir=1`, and the World Map's
    `InstanceInterior` — the bosses behind that door, i.e. the wing breakdown).
  - The bosses in order (Forever `DungeonEncounter`, Game files) as jump
    links, then each boss's section (`#boss-<slug>`, a shareable deep link;
    `hooks/useScrollToHash.ts` scrolls to it once the data has loaded) with its
    drops: icon, `ItemNameLink` (hover tooltip → item page), slot/type and
    drop chance (Classic data). Raids are left out.
  - **Dungeons run in parts** (Blackrock Spire, Dire Maul, Scarlet Monastery, Stratholme, Maraudon):
    `data/dungeons/dungeonSections.ts` names each part (run order) and its DungeonEncounter ids;
    `lib/dungeons/dungeonSections.ts` (`dungeonSections`, `bossesInRunOrder`) groups the bosses, game order
    within a part, and puts a boss no part names under "Not placed in one part" (Postmaster Malown: either
    side of Stratholme). The jump list heads each part (Classic data badge) and numbers on through the
    parts, each boss's section names its part; the phone's boss list and MGA Dungeon Quests' left page
    (`section` on each boss in `Data.lua`; a boss that ends its part counts as "last" for the don't-leave
    warning) do the same. Parts are Classic's layout from warcraft.wiki.gg, checked against cmangos spawns —
    never guessed: a boss without a source stays unplaced. No per-part levels: Forever's LFGDungeons give
    LBRS/UBRS and Dire Maul's wings one ContentTuning each. BRD, Gnomeregan and Uldaman aren't split.
    `wowDungeonSections.test.ts` fails on an id that isn't the dungeon's boss or sits in two parts.
  - **Before you go** (`components/dungeons/beforeYouGo/DungeonBeforeYouGo`,
    after "Where it is", Classic data badge; not on Forever's own dungeons):
    the operator's "easy way to see what quest prereqs I need". One card per
    line (`lib/dungeons/questLines.ts`, your faction): the quests before a
    dungeon quest in order, then the quest, each with giver, zone · sub-zone ·
    coords, Directions and a link to its quest page. A dungeon quest another
    line passes through is a step ("Dungeon quest" chip) of that line, never a
    line of its own; quests with exactly the same quests before them share one
    line (Red Silk Bandanas · The Defias Brotherhood). Chain steps' givers come
    from `DungeonQuest.pickupSteps` (decoded from the same rows as `chain`;
    `QuestPageResult` omits it). **Progress:** a tick box per step, saved in
    this browser under `QUESTS_DONE_STORAGE_KEY` (quest ids, one list for every
    page, `hooks/useQuestsDone.ts`); ticking a step ticks the ones before it,
    unticking unticks the ones after, and a line's dungeon quests at the end
    are side by side (`lib/dungeons/questLineProgress.ts`). Each card says
    "Not started — step 1 of N …", "Next: step K of N · <quest> from <giver>
    in <zone>" (that row highlighted, `aria-current="step"`) or "All done".
    **Battle.net:** with a saved character (`characterSlug`), the quests it
    completed (`GET /wow/characters/{slug}/quests/completed`,
    `hooks/useBattleNetQuests.ts`) are ticked too — `aria-disabled`, a
    "Battle.net" chip, can't be unticked; manual ticks stay separate and
    "Clear my manual ticks" clears only those. Where you are uses
    `withImpliedSteps` (a done step implies the ones before it: Battle.net can
    list a later step without an earlier one). One helper line
    (`BattleNetQuestsLine`) by state: no character → ticks hint + pick link;
    loading skeleton; 404 → "can't find"; error → retry (operator, 2026-11-16).
    **World Map:** `continentPickupLinks` (`lib/dungeons/questPickupsMapLinks.ts`)
    builds the World Map's own `#view=` share link on the continent map with
    each giver out in the world marked once (zone % → world → continent %),
    one at the top for every line and one per card; capped at
    `MAX_MARKS_PER_MAP`.
  - **Quests** (`components/dungeons/quests/DungeonQuests`, after "Where it
    is"; `Dungeon.quests`, decoded by `lib/dungeons/decodeDungeonQuests.ts`):
    the quests for your faction (the World Map's saved faction, a "Quests for"
    toggle; "N" quests show for both), lowest level first, each a collapsible
    row: who gives it (out in the world → `questGiverMapHref`, the World Map's
    own `#view=` share link zoomed on the giver with one read-only quest mark,
    plus coordinates and `directionsHref`; or "Inside the dungeon" / an item
    that starts it), the quests before it as an ordered list ending with this
    one, objectives (an "Inside the dungeon" chip on targets found only
    there), rewards (`ItemNameLink`, choose-one and also-get) and who takes it
    back. Badges: the section's "in the Forever game files" note (Game files —
    every quest is in Forever's `QuestV2`); title, levels, objectives and
    rewards are "Seen in game" + date when the operator's client cache has the
    quest, else Classic data; giver, chain and hand-in are always Classic data.
    A dungeon's quests = filed under one of its areas (`ZoneOrSort` →
    `dungeon_areas`: AreaTable names "X" / "The X" + `Map.AreaTableID`) or
    with an objective only found inside (creature / object spawns all on the
    instance map, or an item every direct dropper of is inside —
    `quest_places.py`). Repeats (same title, givers by name, objectives,
    rewards) and quests another listed quest leads on from are dropped.
    Rewards are only items in `items.json`.
    Sharing: a shareable quest with quests before it says "Shareable only if
    they've done the N quests before it" and lists them when opened
    (`questSharingText`) — sharing alone doesn't get a party member the quest.
- Built in the browser from files the World Map already ships
  (`classicDungeons.json`, `classicInteriors.json`, `zones.json`,
  `travel.json` — decoded with the World Map's own `decodeZone` /
  `decodeTravel` into a `DungeonWorld`) plus `data/dungeons/lootItems.json`
  (Forever item names/slots), `data/dungeons/dungeonFacts.json` (Forever group
  sizes), `data/dungeons/classic/bossLoot.json` and
  `data/dungeons/classic/entryRequirements.json` (cmangos GPL — keep LICENSE +
  README), all lazy-loaded once by `lib/dungeons/loadDungeons.ts` and decoded
  by the pure `decodeDungeons.ts`. Slugs: `dungeonSlug` / `uniqueSlugs` (a
  repeated boss name gets `-2`) — don't change them, they're links.
- **Forever's own dungeons** (City of Dalaran, Ruins of Lordaeron, … — the nine
  LFGDungeons rows whose `Map` isn't in `classicDungeons.json`; Demon Fall
  Canyon / Karazhan Crypts / Manor Mistmantle aren't in the finder and stay
  out) come from `data/worldMap/foreverDungeons.json`, client-only, written by
  `scripts/wow_world_map/forever_dungeons.py` in the World Map build. The
  client has no entrance trigger for them, so "Where it is" is the AREA the
  game puts it in (`areas.json` label, `_AREA_NAMES` when it's named
  differently) — never a door, never guessed; no area = "We don't know where
  the entrance is yet." They are `newInForever` ("New in Forever" tag on the
  list), `requiredLevel` / `entryRequirements` null ("Not known yet", no
  badge), and `ForeverDungeonBosses`: one unnumbered list "in the
  game's list order" plus one loot-unknown line. Re-pull after each client
  update.
- **Forever dungeon quests come from Blizzard's Game Data API** (the source of
  truth — check it before client/Classic data): `scripts/wow_forever_quests/`
  writes `data/dungeons/foreverDungeonQuests.json` (in `wow_refresh` after the
  quest build; needs `BLIZZARD_CLIENT_ID/_SECRET`). A dungeon's quests = the
  "Dungeon"-typed (81) quests in each `/data/wow/quest/area/{id}` whose
  `AreaTable.ContinentID` is the instance or whose name is the dungeon's. Only
  type 81: the areas also hold the town's own quests (City of Dalaran has 4
  Dungeon quests a faction) and Classic "Blackmaw Hold" quests.
  `BlizzardStatic` retries a dropped connection with backoff. The API has
  no level, giver or objectives — the page (`ForeverDungeonQuests`, Official
  badge) shows a level only from `quests/questSeen.json` ("Seen in game"),
  never inferred; a one-item "choice" shows as "You get". Quests filed under the
  surrounding zone aren't listed.
- **Loot, group sizes and entry requirements are GENERATED** —
  `python -m scripts.wow_dungeons.build` (from `backend/`, after the World Map
  and Items builds; group sizes from wago.tools `Map`, entry requirements in
  `wow_dungeons/entry.py`). The Forever client has no
  JournalEncounter* tables, so a boss's loot is its cmangos loot table (rolled
  by `wow_item_pages/loot_chances.py`, world pools excluded, chance ≥ 0.5%)
  keeping only items in `items.json` — never filled from Classic Era items.
  Encounter → creature names that differ are in `ENCOUNTER_CREATURES`
  (`boss_loot.py`). A boss with no loot table reads "No loot list for this
  boss yet"; one whose Classic loot isn't in Forever yet says so.
  `tests/test_wow_dungeons_generator.py`, `src/__tests__/wowDungeons.test.ts`,
  `e2e/mocked/wow-forever-dungeons.spec.ts`.
- Every dungeon on the index has a boss list — `test_wow_interiors_generator.py`
  and `wowDungeons.test.ts` fail otherwise (the vitest's
  `NO_BOSS_LIST_EXCEPTIONS` is the only place to excuse one, with a reason).
- **Quests are GENERATED** by the same build (`wow_dungeons/quests.py`,
  `quest_places.py`) into `data/dungeons/classic/dungeonQuests.json` (cmangos
  `quest_template`, quest relations, spawns, loot — GPL) and
  `data/dungeons/dungeonQuestsSeen.json` (the operator's Forever
  `Cache/WDB/enUS/questcache.wdb`, read by `quest_cache.py`; the build takes
  `--quest-cache` / `WOW_FOREVER_QUEST_CACHE` and stops when it's missing;
  never commit the raw cache). Records the reader can't parse (Forever's
  profession writs) are skipped; the build stops if one is a dungeon quest.
  Reward items are in `wanted_ids()` for icons. Tests:
  `tests/test_wow_dungeon_quests_generator.py`,
  `src/__tests__/wowDungeonQuests.test.tsx`,
  `e2e/mocked/wow-forever-dungeon-quests.spec.ts`.
- **Sharing and quest lines.** `shareable` is the client cache's quest flags
  bit 8 (int[25]) on the seen row, else cmangos `QuestFlags & 8` — they agree
  on every dungeon quest checked. A seen row written before that column holds
  `null` there, and the page then tags the fact "Classic". `chain` is the
  quests before (`PrevQuestId`), `after` the quests after (`NextQuestInChain`,
  then `NextQuestId`, then quests whose `PrevQuestId` is this one; same side,
  no loops, `MAX_CHAIN`). Quest-database shards carry a `steps` table naming
  every quest in their quests' lines, because a line spans shards.
- **Never name an NPC of the other side.** Anywhere a page picks one quest
  giver or turn-in out of several, pick with `npcFor(list, faction)`
  (`api-client/src/wow/lib/npcs/npcSides.ts`), never `list[0]`. Quest shards
  carry no side per NPC: `scripts/wow_npc_sides` writes
  `data/npcs/classic/npcSides.json` from the cmangos `Faction` and the Classic
  `FactionTemplate` table (Classic only; never guess from a name). Item, food,
  crafting and World Map rows have their own side column. A quest whose givers
  all serve one side is that side's, whatever its race list says
  (`questSideFor`; `wow_gear` applies the same rule, so it runs after
  `wow_npc_sides`). `wowNpcFaction.test.ts` sweeps every class and faction.
- **The client empties its quest cache when Forever patches.** Seen rows the
  new cache lacks are kept from the last committed file (`merge_seen`,
  `earlier_seen`), each with its own `seenOn`; never delete
  `dungeonQuestsSeen.json` / `questSeen.json` before a rebuild, or every
  quest seen before the patch loses its Forever data.
- **The same carry-over holds for every "Seen in game" list.** Rares
  (`rares.json`, `seen_rares` / `earlier_rares`), hunter-pet beasts
  (`hunterPets.json` `seen`, `seen_rows` / `earlier_seen_beasts`), the
  Library's reward quests and the Changes feed's new quests (both read
  `questSeen.json`, so `wow_quests` runs before them) keep a `seenOn` per row.
  A row is dropped only when the new cache met that creature or quest as
  something else; a file from before the per-row column falls back to its
  file-level `seenOn`.

#### Rares (`/wow-forever/rares`)

- `pages/WowRaresPage.tsx`: every Classic rare and rare elite with an
  open-world spawn plus the rares new in Forever, lowest level first (new in
  Forever last). Each card (`components/rares/RareRow`): name,
  classification chip ("Seen in game" + date when the Forever client has met
  it — `Rare.seenOn` — else Classic data), level (Classic data), where it spawns +
  "Show on map", a `/target <Name>` line with Copy, its own drops
  (`BossLootRow` → `ItemNameLink`) and a "Seen / killed" tick
  (`mga.wowForever.rares.checklist.v1`, `useChecklist`, "Clear seen / killed").
- Filters live in the URL (`?zone&min&max&fit=1&confirmed=1`, replace history,
  `hooks/useRareFilters.ts`, pure `lib/rares/rareFilterParams.ts` +
  `filterRares.ts`). "Fits my level" = 3 below to 2 above the World Map's
  saved level (`mga.wowForever.worldMap.player.v1`, edited here too); level
  filters drop rares with no level. "Confirmed in Forever" (chip) keeps only
  rares the client has met. "Copy macro" packs the filtered names into
  `/target` macros of at most 255 characters each (`lib/rares/targetMacros.ts`,
  a line break counts as one; shows "N / 255 characters" per macro).
- "Show on map" = the World Map's own `#view=` share link
  (`lib/rares/rareMapHref.ts`): the zone with most of its spots, fitted to
  them, a read-only ★ mark per spot, the Rares layer previewed on.
- **World Map "Rares" layer** (`MAP_LAYER.rares`, share code `ra`, off by
  default): every spawn of every rare for both factions, marker id
  `rare:<id>:<i>`. Rares load lazily (`lib/rares/loadRares.ts`, `useRares`)
  like the gathering spots; `layerCounts` takes the loaded lazy sources
  (`LazyLayerSource`) and shows "loading" / "didn't load" until then. Picking
  a rare pin shows `RareMapCard` under the map (drops with item tooltips).
- **Data is GENERATED** — `python -m scripts.wow_rares.build --creature-cache
  <creaturecache.wdb>` (from `backend/`, in `wow_refresh` after the changes
  build; `--creature-cache` / `WOW_FOREVER_CREATURE_CACHE`, stops when missing;
  never commit the raw cache). The list = every cmangos `creature_template`
  with `Rank` 2 (rare elite) / 4 (rare) and an open-world spawn, plus every
  creature the operator's Forever `Cache/WDB/enUS/creaturecache.wdb` calls a
  rare (`wow_rares/creature_cache.py`; same codes). A creature the client has
  met is "confirmed" (`data/rares/rares.json`: Forever's name and
  classification); a Classic rare the client shows as something else is left
  out. Classic name, rank, levels, spawns (continents only, event-only spawns
  dropped, spots within a few yards merged) and drops come from cmangos
  (`data/rares/classic/rareSpawns.json`, GPL — keep LICENSE + README). Drops
  are the creature's own loot (`boss_loot.creature_drops`) at ≥ 2%
  (`NOTABLE_DROP_CHANCE`; shared-table greens drop out) and only items in
  `items.json`; their ids are in `wanted_ids()` for icons.
  Tests: `tests/test_wow_rares_generator.py`, `src/__tests__/wowRares.test.ts`,
  `e2e/mocked/wow-forever-rares.spec.ts`.

#### Reputation rewards (`/wow-forever/reputation`)

- `pages/WowReputationPage.tsx`: every item and recipe that asks for a faction
  standing, one card per faction (`components/reputation/FactionRewardsCard`,
  first 8 rewards then "Show N more"), lowest standing first. Each reward
  (`ReputationRewardRow`): `ItemNameLink withIcon`, a tag chip, standing,
  client price (`priceText`, before any discount), required level / skill,
  what a recipe teaches, Classic vendors (`RewardVendorLine`: place · coords +
  Directions; an instance vendor names its instance, no map link) and Classic
  quests; "Who sells it isn't in our data yet" when neither is known.
  `FactionEarnPanel`: top 5 quests and farmable creatures (most open-world
  spots first) plus every instance, per Classic data; factions new in Forever
  say it isn't known.
- Tags (`lib/reputation/rewardFit.ts`): a recipe or item with a skill line →
  that profession if picked, else "Not for you" (2942 is the client's First
  Aid child line); class-limited to other classes → not for you; in
  `items.json` → the class when `canWear` at 60 and `classItemScore` > 0
  (leveling weights with Stamina left out, so a melee ring isn't a caster's);
  bags, consumables, reagents, quest, misc and tabards → "Anyone".
- Class and side come from `usePlayerSettings` (edited here); professions are
  stored in `mga.wowForever.reputation.professions.v1` (default Tailoring +
  Enchanting). Show (`?show=mine|class|profession|general|all`, default
  "Good for me") and `?faction=<id>` live in the URL
  (`lib/reputation/reputationFilterParams.ts`). Rewards whose faction or race
  mask is the other side's are never listed; the count line says how many.
- Data: `python -m scripts.wow_reputation.rewards_build [--hotfix-cache]`
  (in `wow_refresh`, after the World Map and Professions builds) →
  `data/reputation/reputationRewards.json` (Forever ItemSparse
  `MinFactionID`/`MinReputation`; deprecated and `JUNK_NAME` items dropped;
  a reward with no race mask takes its faction's side: Blizzard's
  `reputation-faction/{id}` `player_faction`, else the side whose races start
  Hated in the `Faction` table — `faction_sides.py`, needs `BLIZZARD_*` creds)
  and `data/reputation/classic/reputationRewardSources.json` (cmangos: Classic-only
  reputation items, vendors incl. hostile quartermasters and instance vendors
  — `classic_sources.ReputationSources` — reward quests, and how to earn each
  faction from `quest_template.RewRep*` and `creature_onkill_reputation`; GPL —
  keep LICENSE + README). Loaded lazily with the item list (`useReputation`).
  Tests: `tests/test_wow_reputation_rewards_generator.py`,
  `src/__tests__/wowReputationRewards.test.ts`,
  `src/__tests__/wowReputationRewardsList.test.tsx`,
  `e2e/mocked/wow-forever-reputation.spec.ts`.

#### Vendors (`/wow-forever/vendors`)

- The gear worth buying for a class, level and side: per slot the best few vendor
  items, "Just gold" apart from "Needs reputation", grouped by who sells them.
  With the selected character of that class, only upgrades over what it wears;
  without one, items under `VENDOR_WORTH_PCT` of the slot's best pick are left
  out ("show weaker items" is `?all=1`). Items already worn, off hands for a two-hander and off-hand weapons
  for a shield wearer are never picked (`lib/character/handsHeld.ts`). Scoring is Best gear's (leveling weights
  below 60), logic in `lib/vendors/buildVendorView.ts`.
- PvP: Forever sells rank sets for Honor and Blizzard has published no vendor,
  place or price, so Classic's rank gear is never listed as Forever's. The panel
  has Blizzard's rank unlocks (`data/vendors/pvpRankRewards.ts`, hand-entered)
  and the doors of Classic's two PvP halls.
- Data: `python -m scripts.wow_vendors.build --hotfix-cache <DBCache.bin>` (in
  `wow_refresh`, after the gear build) writes `data/vendors/vendorItems.json`
  (Forever client: price, standing) and `data/vendors/classic/vendorSources.json`
  (cmangos, GPL — keep LICENSE + README: vendors, places, stock, vendor
  conditions). Never hand-edit.
  Tests: `tests/test_wow_vendors_generator.py`,
  `src/__tests__/wowVendors.test.ts`, `e2e/mocked/wow-forever-vendors.spec.ts`.

**Raid preparation** (`/wow-forever/raid-prep`): a tickable list per open
raid (Barrow Deeps 10, Hyjal Summit 20, Onyxia's Lair 40), in the order to do
it, for the chosen class and spec. Raid facts, class duties and group rules of
thumb are hand-written in `api-client/src/wow/data/raidPrep/*.ts`, each with its
provenance; only Blizzard's articles count as "Official". Another raid opens by
adding it to `raidPrepRaids.ts` and `backend/scripts/wow_raid_prep/spec.py`.

- Data: `python -m scripts.wow_raid_prep.build` (part of `wow_refresh`) writes
  `raidPrep.json` (attunement checked against Blizzard's API, bosses and
  consumables) and `classic/sources.json`. Consumables come from the Discord
  bot's selector; `tests/test_wow_raid_prep.py` fails if the two drift.
- Item and enchant ticks are the Pre-raid BiS page's; consumable ticks clear per
  raid. Gear and resistance picks reuse `loadPreBisSlots`.

**Pre-raid BiS plan** (`/wow-forever/pre-bis`): the best pre-raid item and
enchant per slot, every way to get each, one checklist per dungeon and a travel
route, for the chosen class, spec and faction. Logic in
`api-client/src/wow/lib/preBis/` (ranking is Best gear's `rankPreRaid`), shown by
`components/preBis/`. Ticks are kept in the browser.
- Every fact carries a provenance badge. A quest is checked one by one
  (`questProof`): seen in the operator's client, else listed by Blizzard's Game
  Data API (`data/preBis/foreverQuests.json`), else Classic. The API often leaves
  a quest's item rewards empty, so absence proves nothing. Drops, vendors, quest
  givers, recipe sources, keys and route positions have no Forever source and are
  always Classic (`data/preBis/preBisProofTags.ts`).
- `python -m scripts.wow_prebis.build` (in `backend/`, needs `BLIZZARD_CLIENT_ID`
  / `_SECRET`; part of the data refresh) rewrites `foreverQuests.json`. Tests:
  `tests/test_wow_prebis_check.py`, `src/__tests__/wowPreBis.test.ts`,
  `e2e/mocked/wow-forever-pre-bis.spec.ts`.
- Phone: `mobile/src/features/wow/preBis/PreBisScreen.tsx` (route `pre-bis`): the settings are Best gear's card without the level and
  PvP (`GearSettingsCard isPreRaid`), and the four parts the website scrolls through (slots, dungeon runs, route, enchants) are shown
  one at a time under a tab control, the part kept when the class changes. The words (`PRE_BIS_COPY`), the sentence for each way to get an
  item (`preBisWayText`, `preBisEnchantText`), a place's text and map link (`preBisSpotText`) and the progress (`usePreBisProgress`:
  ticks, worn gear, covered picks, runs, route) are shared with the web page through `api-client`. A place opens the phone's World Map on
  that spot through `WowLink` (the website opens directions there). Adding a Syndicator bags file isn't on the phone, so only what the character
  wears (and a reading saved on the device) is ticked for you. Tests: `mobile/__tests__/wowPreBis.test.tsx`,
  `wowPreBisWithoutBigData.test.ts`, `wowPreBisText.test.ts` (api-client).

#### Library books (`/wow-forever/library`)

- `pages/WowLibraryPage.tsx` + `components|lib|hooks|data|types/library/`:
  "Turning books in" (who takes the books and how many a reward needs — both
  "Not known yet", `LIBRARY_UNKNOWN`), each reward quest (link to
  `/wow-forever/quests/:id`, Seen in game + date, choose-one rewards via
  `ItemNameLink`), the library cards (Game files) and every book: icon, name,
  item level (Game files badge), the in-game description, "Where: Not known
  yet" and a "Found" tick (`mga.wowForever.library.checklist.v1`,
  `useChecklist`, "Clear found"). Filters live in the URL (`?q&ilvl&hide=1`,
  replace history, `hooks/useLibraryFilters.ts`, pure
  `lib/library/libraryFilterParams.ts` + `filterBooks.ts`; an item-level chip
  counts with the other filters on). No map link until a book's location is
  known — never guess one, and never fill locations, the turn-in NPC or the
  book count from a fan site.
- **Data is GENERATED** — `python -m scripts.wow_library.build --hotfix-cache
  <DBCache.bin> --quest-cache <questcache.wdb>` (from `backend/`, in
  `wow_refresh` before the icons build; reads `items.json`) writes
  `data/library/library.json`: books = every Forever `ItemSparse` row whose
  description ends "… addition to any library's collection." (40 today),
  cards = "<city> Library Card" rows, reward quests = quest-cache titles
  naming the Library (Friend of the Library, 78150) with their rewards. A
  reward missing from `items.json` stops the run. Book, card and reward ids
  are in `wanted_ids()` for icons. Tests:
  `tests/test_wow_library_generator.py`, `src/__tests__/wowLibrary.test.ts`,
  `e2e/mocked/wow-forever-library.spec.ts`.

#### Legacy planner (`/wow-forever/legacy`)

- `pages/WowLegacyPage.tsx` + `components|lib|hooks|data|types/legacy/`: a
  summary strip (this character's points spent / left of the cap, the points
  the ticked challenges add up to for the whole account, the account rank),
  the planner, the challenges checklist and the account rank's reward track.
  Below the page note, `ExplorerAddonCard` downloads MGA Explorer (+ MGA
  Waypoints) for the "Explorer" challenge; see the MGA Explorer addon entry.
  Points are earned once per challenge and shared by every non-Hardcore
  character; each character spends up to the cap (16) over the three trees
  (Professions, Adventure, Resourcefulness). Everything the game files don't
  say reads "Not known yet" (`LEGACY_UNKNOWN`: how a talent grows per rank,
  whether linked talents need the earlier one, how the account rank goes up).
- Trees are drawn from the nodes' own grid positions (`col` / `row`, tiers
  left to right) with their edges (`LegacyEdges`; dashed into a "coming in a
  future update" placeholder). Side by side from `lg`, tabs below it. Click /
  tap adds a rank; right-click, a long press (`useLongPress`) or the details
  panel's − removes one. Rules are pure (`lib/legacy/legacyRules.ts`): a node
  takes up to its max ranks (placeholders none), the total is capped, and a
  gated node (5 / 10) opens once that many points are in its tree in nodes
  with a lower gate. Edges are drawn but NOT enforced (the files don't say
  what they require).
- **The plan is the URL**: `?b=1-<tree1>-<tree2>-<tree3>` (one digit per node
  in file order, trailing zeros dropped, `lib/legacy/legacyPlanCode.ts`;
  replace history). Decoding is strict (length, version, tree count, digits,
  then `isLegalPlan`) → an empty plan and "That plan link doesn't work". Bump
  the version for any format change; never reorder a tree's nodes. Copy link
  + Reset reuse `TalentShareBar`.
- Challenge ticks: `mga.wowForever.legacy.checklist.v1` (`useChecklist`,
  "Clear ticks"), per browser — the page says points are per account.
  Rewards are plain names (their items aren't in `items.json`).
- **Data is GENERATED** — `python -m scripts.wow_legacy.build --hotfix-cache
  <DBCache.bin>` (from
  `backend/`, in `wow_refresh` before the icons build) writes
  `data/legacy/legacy.json` from the Forever client (`load_forever_tables`,
  wago `wowf` + hotfixes): TraitSystem 45's trees (TraitTree / TraitNode /
  TraitNodeEntry / TraitDefinition, gates from TraitCond, edges from
  TraitEdge), the "Legacy" currency cap, challenges from the currency's
  source rows (merged by text + title, by category), and the "Renown - Legacy
  Rank" reward track. Currency, node, challenge and reward icons are in
  `wanted_ids()`. Tests: `tests/test_wow_legacy_generator.py`,
  `src/__tests__/wowLegacy.test.ts`, `e2e/mocked/wow-forever-legacy.spec.ts`.

#### Races (`/wow-forever/races`, `/wow-forever/races/:race`)

- `pages/WowRacesPage.tsx`: every playable race (Alliance then Horde, races new
  in Forever last in each) as a card (`components/races/RaceCard`): faction,
  starting zone + its badge (Classic data; Unconfirmed for the Skyborne, whose
  Zephras Isle start is the World Map's own note — `UNCONFIRMED_START_ZONES`)
  + "Show on the World Map", class chips ("New in Forever" on a combination
  Classic didn't allow), the racial names as jump links, then each racial
  (`RacialRow`: icon, Active / Passive, status). Statuses: New / Changed /
  Same as Classic / Removed in Forever. A changed racial shows Classic Era |
  Forever side by side (`RacialCompare`) and "Was: <name>" when renamed;
  removed ones are collapsed at the bottom with their Classic text
  (`RemovedRacials`, opened by a link to one of them). Class versions read
  "Warrior, Rogue: …". `/races/:race` shows one card (an unknown slug says so).
  Never write a "best race" verdict.
- Anchors: `#<race slug>` and `#<race slug>-<racial slug>` (`Racial.key`) —
  links; never change one. `useScrollToHash` scrolls once loaded.
- Filters live in the URL (`?faction&class&status&changed=1`, replace history,
  `hooks/useRaceFilters.ts`, pure `lib/races/raceFilterParams.ts` +
  `filterRaces.ts`); every chip shows what the list would hold with it picked
  (`raceFilterCounts`). A racial filter drops races left with no racial;
  "Only changed" hides "Same as Classic" and keeps removed racials.
- **Data is GENERATED** — `python -m scripts.wow_races.build --hotfix-cache
  <DBCache.bin>` (from `backend/`, in `wow_refresh` after the Rares build,
  before icons) writes `data/races/races.json` from the Forever client
  (ChrRaces, CharBaseInfo, SkillLine / SkillLineAbility / SkillRaceClassInfo
  racial lines, Spell* with hotfixes; tooltip text from
  `scripts/wow_food/tooltip.py`) compared with the Classic Era client, and
  `data/races/classic/racials.json` (the Classic Era client's text of
  changed / removed racials, and Classic starting zones from cmangos
  `playercreateinfo` — GPL, keep LICENSE + README). Racials are paired by spell id, then name. A token
  the game files can't fill (War Stomp's target count, Berserking's linked
  spell, Find Treasure's until-cancelled duration) is printed as "?" and the
  racial is `partial`; statuses compare the texts with "?" in place. Never
  fill one from another source. Racial icons go into `wowIcons.json` `files`.
  Tests: `tests/test_wow_races_generator.py`, `tests/test_wow_spell_tooltip.py`,
  `src/__tests__/wowRaces.test.ts`, `e2e/mocked/wow-forever-races.spec.ts`.

#### Talent calculator (`/wow-forever/talents`, `/wow-forever/talents/:class`)

- `pages/WowTalentsPage.tsx`: the class picker (links, so Back returns to the
  last class), then the class's three trees in the game's 7 × 4 grid
  (`components/talents/`): side by side from `lg`, one at a time behind tabs
  below it. Click / tap adds a point; right-click, a long press
  (`hooks/useLongPress.ts`, touch / pen only) or the details panel's − takes
  one out. Each grid is one Tab stop (roving tabindex): arrows move, Enter
  adds, Shift+Enter removes. Hover / keyboard focus shows `TalentTooltip`
  (`useHoverTooltip`); the picked talent's `TalentDetails` shows the rank you
  have and the next one, what blocks a change, and − / + (44 px).
- Rules are Classic and pure (`lib/talents/talentRules.ts`): level 10–60,
  points = level − 9; a row opens at 5 points per row above it in that tree;
  a prerequisite needs its max rank (same-row and diagonal ones exist); a point
  can't come out while a dependent or a lower row needs it. Grid / arrow
  geometry is `data/talents/talentGridLayout.ts` + `lib/talents/talentArrows.ts`.
- **The build is the URL** (`hooks/useTalentBuild.ts`, `useWowSearchParams`,
  every change replaces history): `?b=2-<tree1>-<tree2>-<tree3>` — one digit
  per talent in the file's order (tier, then column), trailing zeros dropped
  (`lib/talents/talentBuildCode.ts`) — and `?lvl=` (omitted at 60). Decoding is
  strict: wrong version / tree count / characters / length or a build no
  character could have (`isLegalBuild`) → an empty build and "That build link
  doesn't work". Version 2 = the live trees; a `1-` link (the old Classic
  trees, a different talent order) deliberately reads as no build. Bump the
  version for any format or order change; never reorder a class's talents within
  a version. "Copy link" = `shareOrigin()` + path + query.
- **Data is GENERATED** — `python -m scripts.wow_talents.build --hotfix-cache
  <DBCache.bin>` (from `backend/`, in `wow_refresh` before the icons build). The
  trees are the LIVE game's, from Blizzard's Game Data API (`static-forever-us`,
  `scripts/wow_talents/blizzard_api.py`; needs `BLIZZARD_CLIENT_ID` /
  `BLIZZARD_CLIENT_SECRET` in `backend/.env` — missing ones stop the run, and
  `wow_refresh apply` checks them before repinning). The client's Talent /
  TalentTab rows are the old Classic trees and are NOT used. Each spec's nodes
  (`display_row` 1–7, `display_col` in three bands, `TREE_COLUMN_BASES`) become
  the trees; ids are Blizzard's talent ids; each rank's text is Blizzard's own
  description (`Official` badge, `PROVENANCE_DETAIL.liveTalents`). A node outside
  the 7 × 4 grid or a requirement on a lower row is printed and left out.
  `data/talents/<class>.json` = `{source, apiBuild, classId, trees}`. Icons:
  the client's SpellMisc for the rank-1 spell, else Blizzard's spell media.
  `data/talents/classic/<class>.json` (Classic Era wording + cmangos
  `spell_template` numbers, GPL — keep LICENSE + README) holds the Classic text
  of ranks whose Forever text differs ("Changed in Forever. Classic: …"). A
  talent matches Classic by rank-1 spell id, else by name; one with no match is
  `newInForever` ("New in Forever" badge and dot in compare mode). Each class is
  its own lazy chunk (`data/talents/talentFiles.ts`,
  `lib/talents/loadTalentClass.ts`). Talent and tree icon file ids go into
  `wowIcons.json` `files` (publish them with `wow_icons.publish`).
  Tests: `tests/test_wow_talents_generator.py`,
  `tests/test_wow_spell_tooltip.py`, `src/__tests__/wowTalentRules.test.ts`,
  `src/__tests__/wowTalentBuildCode.test.ts`, `e2e/mocked/wow-forever-talents.spec.ts`.
- `?talent=<id>` (`TALENT_PICK_PARAM`, `lib/talents/findTalentPosition.ts`)
  opens the calculator on that talent's tree with its details showing — the
  Changes feed links with it. Read once on load; an unknown id is ignored.
- Phone: `mobile/src/features/wow/talents/` (`/talents` the class list, `/talents/[class]` the calculator), on the generic
  `features/wow/trees/` (`SpendCell`, `SpendBar`, `RankCounter`, `TreeArrows`) that the Legacy planner reuses. One tree at a time
  behind `SegmentedControl` tabs (all three side by side from 848 dp wide). A tap adds a point, a long press (500 ms) takes one out,
  and the pinned bar has − / + and "What it does". Each cell is one `adjustable` element: its label and value come from
  `lib/talents/talentCellLabel.ts` (words only, rank in the value), and a refused tap picks the cell and writes nothing.
  `useTalentBuild`'s `add` / `remove` return what they did (`TalentChangeResult`) for the announcement. The phone-only `?tree=` keeps the
  tab; `?talent=` is read once. Cell states never use opacity (`constants/wowTreeCellStyles.ts`, contrast tested). No new data files:
  the character sheet already bundles all 18 talent files (`wowBundledData.test.ts`).

#### Changes vs Classic (`/wow-forever/changes`)

- `pages/WowChangesPage.tsx`: one category at a time (Talents / Class spells /
  Items / Quests / Zones & maps, `data/changes/changeCategories.ts`), a class
  filter (talents, spells, items only), a search (every word, any order,
  `worldMap/searchText`) — all in the URL (`?cat&class&q&since`, replace
  history, `hooks/useChangeFilters.ts` on `useWowSearchParams`), 50 rows at a
  time. Each card: icon, name linked to our own page (item page with tooltip,
  talent calculator `?talent=`, World Map `?m=`; none for spells, map rows or
  zones not on the World Map), kind chip, the generated sentence, Classic |
  Forever rows (a table from `sm`, stacked on a phone), and badges: Game files
  (Official for talents, which come from the live API trees; Seen in game + date
  for quests named from the operator's cache) plus
  Classic data on changed rows. "Only what changed since build X" shows only
  once `index.json` has a `previousBuild` (after a second refresh); until then
  a note says so.
- **Data is GENERATED** — `python -m scripts.wow_changes.build --hotfix-cache
  <DBCache.bin> --quest-cache <questcache.wdb>` (from `backend/`, in
  `wow_refresh` after the Items and Talents builds). Every row is a diff of the
  Forever client (`wowf` + hotfixes) against Classic Era (`wow_classic_era`):
  talents from the calculator's own output (a talent spell is never also a
  class-spell row); items from `items.json` (name,
  quality, ilvl, required level, armor, weapon damage / speed, primary stats —
  equip-spell stats aren't compared) plus new gear, consumables and recipes;
  class trainer spells (`SkillLineAbility` × `CLASS_LINES`, tooltip text with
  tokens filled; a rank with an unfilled token is a gap, never compared);
  QuestV2 ids not in Classic, named only from the quest cache; UiMap / Map rows
  not in Classic. Sentences are generated (`wow_changes/describe.py`) — never
  hand-write one. `index.json` (counts, builds, gaps, shard list) is in the
  page's chunk; each shard (`items.json`, `itemsNew.json`, `quests.json`,
  `zones.json`, `classic/talents.json`, `classic/spells.json` — cmangos GPL,
  keep LICENSE + README) is its own lazy chunk (`data/changes/changeFiles.ts`;
  `classChangeFiles.ts` names the two class changes are in, apart, because the phone
  app bundles every file a loader map names, loaded or not).
  Each row's `since` = the build its content first appeared in (`stamp.py`,
  read from the previous files before they're overwritten). Tests:
  `tests/test_wow_changes_generator.py`, `src/__tests__/wowChanges.test.ts`,
  `e2e/mocked/wow-forever-changes.spec.ts`.

#### Spellbook (`/wow-forever/spellbook`, `/wow-forever/spellbook/:class`)

- `pages/WowSpellbookPage.tsx`: the class picker (`components/shared/ClassLinkPicker`,
  shared with the talent calculator), then every spell the class can train in Forever,
  grouped by spell tab, lowest learn level first (`components/spellbook/`). Each card:
  icon, name, tags (Different from Classic / New in Forever, Talent, Passive, race-only),
  first learn level, its ranks behind "Show all N ranks" (each: level, how it's learned —
  "Trainer: <cost>", "From a quest", "From a book" with a Classic data badge, or "Talent
  point" — and its tooltip), then links: the Changes feed (`?cat=spells&class&q`), the
  talent calculator (`?talent=`) and the downrank calculator (`?spell=`). Each card is
  `#spell-<id>` (ids are links — never change one); a deep link scrolls to it with its
  ranks open.
- Filters live in the URL (`?tab&diff=1&q&lvl`, replace history,
  `hooks/useSpellbookFilters.ts`, pure `lib/spellbook/spellbookFilterParams.ts` +
  `filterSpells.ts`): a tab chip counts that tab with the other filters on, the
  "Only different from Classic" chip counts with the tab on. "Your level" keeps spells
  with a rank learnable by then; talent spells (no learn level) drop out and the page says so.
- Talent ranks never carry a level: a talent's spell level isn't when you can take it.
  A blank tooltip reads "This rank's tooltip has numbers we can't read from the game files
  yet." — never worked out from its neighbours.
- Tooltip text is evaluated by `scripts/wow_food/tooltip.py` (shared with talents, changes,
  food, professions): effect values and rolls, description variables (`$<name>`, from
  SpellXDescriptionVariables), `${}` expressions (whole numbers unless `.N`), radius, range,
  target caps (SpellTargetRestrictions), `$e`/`$f`/`$b` (Classic: EffectMultipleValue /
  DmgMultiplier / EffectPointsPerComboPoint) and `$g`. Formulas on the player's own stats
  (`$SPI`, `$SPFR`, `$apm`, `$rap`, `$bh`, …) have no static number and stay unresolved — the
  rank then falls back to Classic's text, else blank. Never fill one in.
- **Data is GENERATED** — `python -m scripts.wow_spellbook.build --hotfix-cache
  <DBCache.bin>` (from `backend/`, in `wow_refresh` after the downrank build) writes
  `data/spellbook/<class>.json` (Forever: tabs, spells, ranks, levels, icons, text, talent
  ids, changed marks, downrank families) and `data/spellbook/classic/<class>.json`
  (cmangos GPL — keep LICENSE + README: `costs`, `quests`, `books`, plus `texts` /
  `levels` for ranks the client lacks, each shown with a Classic data badge). A spell is
  in the book when Classic taught it (trainer, quest reward or book) or Forever added it
  with a level or a talent; SoD copies, hidden and placeholder spells are left out. Each
  class is its own lazy chunk (`data/spellbook/spellbookFiles.ts`,
  `lib/spellbook/loadSpellbookClass.ts`). Spell icons go into `wowIcons.json` `files`
  (publish them with `wow_icons.publish`). Tests: `tests/test_wow_spellbook_generator.py`,
  `src/__tests__/wowSpellbook.test.ts`, `e2e/mocked/wow-forever-spellbook.spec.ts`.

#### Trainers (`/wow-forever/trainers`, `/wow-forever/trainers/:subject`)

- `pages/WowTrainersPage.tsx`: one grouped picker (Classes, then the Professions page's
  groups; `data/trainers/trainerSubjects.ts`), faction + "Your level" (`usePlayerSettings`),
  then the class or profession view (`components/trainers/`). A slug is a class id or a
  `GuideProfession` (`firstaid`).
- Class: "What you can learn at each level", built from the spellbook data
  (`lib/trainers/levelUnlocks.ts`, talent ranks left out) with the levels below yours folded
  away and the next one marked; then "Where to train": the class trainers and, for hunters
  and warlocks, pet / demon trainers (`CLASS_EXTRA_TRAINERS`). No costs: Classic costs are
  wrong for Forever. Links to the spellbook for spell details. Warlock adds "What your demons
  learn at each level" between the two (`demonUnlocks`, same ladder; each unlock tagged with its
  demon and "Grimoire" or "Knows it when summoned"), from `demons` in `data/spellbook/warlock.json`
  (`scripts/wow_spellbook/demons.py`: the `PET_LINES` skill lines, `SpellLevels` = the level the
  Grimoire asks, `AcquireMethod` 2 = known on summon, Grimoire items matched by name from
  Forever's `ItemSparse`; demon icons go into `wowIcons.json` via `spellbook_icon_files`).
- Profession: each rank's skill, level and cap (`lib/trainers/professionRankSteps.ts`:
  crafting from `CRAFTING_RANKS`, gathering from `GATHERING_RANKS`, Cooking / Fishing from
  their route milestones), then every trainer for your faction, and a link to its guide.
- Trainer NPCs are the World Map's `classicServices.json` (cmangos Classic,
  `lib/trainers/serviceTrainers.ts`, capitals first). Forever added trainers Classic doesn't
  have (Horde Paladin, Alliance Shaman, …): an empty list says so, never invents one.
  Tests: `src/__tests__/wowTrainers.test.ts`, `wowTrainersPage.test.tsx`,
  `e2e/mocked/wow-forever-trainers.spec.ts`.
- Icons: every picker chip shows its class / profession icon (`lib/trainers/trainerSubjectIcon.ts`)
  and every unlock its spell's icon (`LevelUnlock.icon`, from the spellbook data).
- Phone: `mobile/src/features/wow/trainers/` (`constants/wowTrainers.ts`), the same data and logic as the web page, and every word of it
  from `TRAINERS_COPY`, `RANK_RECIPES_COPY`, `RANK_ERRAND_COPY`, `MY_PROFESSION_COPY` and `TRAINER_PANEL_COPY` in `data/trainers/trainersConfig.ts` (web and
  phone share them; `lib/trainers/unlockTags.ts` and `selectedTrainer.ts` too). The rank cards reuse the Professions screens' `shared/RankTrainer`,
  `RankErrand` (with the book's icon and link), `RankTrainerList`, `TrainerLine` and `MilestoneWhere`: don't re-implement them here. A trainer's name
  opens their recipes through `shared/SelectTrainerContext`, which turns `TrainerLine` into a button (crafting professions only). `?trainer=` is pushed
  (with the phone-only `pushed=1`, `TRAINER_PUSHED_PARAM`) so Back closes the panel and a second Back leaves the page; a second trainer replaces the first in place; a trainer from a
  link closes in place. The recipe lists load the recipe book, `trainerNpcSpells.json` and
  `recipeSpells.json`, which `wowBundledData.test.ts` counts. Recipe names open the Recipes screen (`RecipeNameLink`). Every trainer and errand NPC has "Show on map" (`npcMapHref`, `shared/MapLink`).
  The menu's Swords icon is phone-only (`PHONE_WOW_ICON_NAMES`).
  Tests: `mobile/__tests__/wowTrainers.test.tsx`, `wowTrainersWithoutBigData.test.ts`.

#### Downrank calculator (`/wow-forever/downrank`)

- `pages/WowDownrankPage.tsx`: class + spell (22 heal / nuke families), your
  level, +healing or +spell damage and optional talent % (more amount, less
  mana — cast-time talents aren't counted, the page says so); then "Suggested
  ranks" (most per mana, most per second, each a `/cast Spell(Rank N)` line
  with `MacroCopyButton`), "How it's worked out" (Game files / Classic data /
  Unconfirmed badges + the below-20 switch), and every rank: a table from
  `md`, cards below it (`components/downrank/`). Ranks above your level are
  greyed and never "best"; a tie goes to the lower rank.
- Math is pure (`lib/downrank/downrankMath.ts`, `wowDownrank.test.ts`):
  amount = base + per-level gain (stops at max level) + bonus × coefficient ×
  penalties, × (1 + talent %); coefficients are the Forever client's own
  (`EffectBonusCoefficient`, per tick for periodic parts). Penalties are
  Classic's: below level 20 = 1 − (20 − learned) × 3.75% — Forever's files
  DON'T include it, so it's on by default, tagged Unconfirmed, and `p20=0`
  turns it off — and downranking = (max level + 5) / your level past
  `fullBonusUntil`. Per second = amount / max(cast, 1.5 s), or / duration for
  a tick-only spell. Chain Heal = first target; Prayer of Healing = per target.
- Settings are the URL (`?spell&lvl&bonus&tal&mana&p20`, replace history,
  `hooks/useDownrankSettings.ts` on `useWowSearchParams`); spell and level are
  always written so a shared link means the same thing. With no URL the World
  Map's saved class / level fill in (a class with no family → Priest); never
  written back.
- **Data is GENERATED** — `python -m scripts.wow_downrank.build --hotfix-cache
  <DBCache.bin>` (from `backend/`, in `wow_refresh` after the Changes build)
  writes `data/downrank/spells.json` (Forever: Spell, SpellName, SpellEffect,
  SpellMisc, SpellDuration, SpellCastTimes, SpellLevels, SpellPower,
  SkillLineAbility; SoD rune copies — AcquireMethod 3 — skipped) and
  `data/downrank/classic/ranks.json` (ranks Forever lacks: cmangos numbers,
  GPL — keep LICENSE + README; empty today). Both are one lazy chunk
  (`data/downrank/downrankFiles.ts`, `lib/downrank/loadDownrank.ts`). Family
  icons go into `wowIcons.json` `files`. Tests:
  `tests/test_wow_downrank_generator.py`, `src/__tests__/wowDownrank.test.ts`,
  `e2e/mocked/wow-forever-downrank.spec.ts`.

#### Server status (`/wow-forever/server-status`)

- `pages/WowServerStatusPage.tsx`: the live section (`WowServerStatusSection`,
  also on the hub with a link here), **Uptime history** and **Can't log in?**.
- **Recording** (`app/services/wow/server_status/`, table
  `wow_server_status_sample`, migration 0050): scheduler job
  `record_wow_server_status` every 5 min + once at boot, its own switch
  `WOW_SERVER_STATUS_RECORDING_ENABLED` (default true) — runs in serve-only
  prod like the prices job. A row is written only on a ruleset's first
  sighting, a status change, or as an hourly checkpoint
  (`CHECKPOINT_INTERVAL`); a failed Blizzard call stores nothing and logs a
  WARNING with Blizzard's error (a gap, never "down"). A per-region advisory
  lock makes an overlapping run skip. Retention 90 days
  (`purge_wow_server_status_history`, daily, always on). By hand:
  `python -m app.cli record-wow-server-status`. Constants:
  `app/core/wow_server_status.py`.
- `GET /api/wow/server-status/history?region=` (public, both modes,
  `max-age=60`): 7 days of points per ruleset (+ the row before the window),
  the current streak's start (`since`, `since_exact` false = older than the
  rows kept) and `max_gap_seconds` (1 h + 2 checks): a point older than that
  with nothing after it is drawn as **no data**.
- Frontend math is pure and tested (`lib/serverStatus/`: `rulesetTimeline`,
  `uptimePercent` — recorded time only, `listOutages`, `streakLine`,
  `formatDuration`); 24h / 7d in `?range=` (replace history). Times are in
  the reader's time zone (`formatLocalDateTime`).
- Login errors are hand-written in `data/serverStatus/loginErrors.ts` — our
  own words, never copied from Blizzard / Wowhead / other sites. Search is
  `searchLoginErrors` (words in any order, or the code's digits); each card
  is `#err-<id>` (ids are links — never change one). Tagged Unconfirmed
  (`PROVENANCE_DETAIL.loginHelp`: our own advice from common player reports,
  not from Blizzard); "Official" only with a linked Blizzard article for
  that error. Tests: `tests/test_wow_server_status_history.py`,
  `src/__tests__/wowServerStatusHistory.test.ts`,
  `src/__tests__/wowServerStatusPage.test.tsx`,
  `e2e/mocked/wow-server-status-history.spec.ts`.

#### Your character (`/wow-forever/character[/:slug]`)

- No Battle.net login: the player types first name + surname; Blizzard's
  Profile API serves Forever characters at `/profile/wow/character/{first-surname}`
  (namespace `profile-forever-us`, US only) with the app's client token.
- Backend: `app/api/wow_characters.py` — `GET /api/wow/characters/{slug}`
  (profile + equipment + statistics + specializations + professions + reputations + pvp-summary + achievements/statistics + collections/mounts + collections/pets, mapped by `services/wow/character/character_mapper.py`;
  `stats` by `character_stats_mapper.py`, `talents` by `character_talents_mapper.py`,
  `professions` by `character_professions_mapper.py`, `reputations` by `character_reputations_mapper.py`,
  `pvp` by `character_pvp_mapper.py`, `collections` by `character_collections_mapper.py`,
  `dungeons` by `character_dungeons_mapper.py`)
  `/{slug}/quests/completed` (`{quest_ids}` from Blizzard's `/quests/completed`,
  works with the client token; the profile is asked first so an unknown name is 404 —
  Blizzard also 404s a character with none yet, read as empty; not stored — only the dungeon
  checklists read it), and `/{slug}/render.png` (Blizzard's `main-raw` render, fetched only from
  `render.worldofwarcraft.com`, refused over 3200x2400 px before decoding,
  cropped to the figure with Pillow). Per-IP limit 30/min on each route
  (separate budgets), in-process 5-min caches (500 profiles, 100 renders),
  `max-age=300`; errors
  400 bad slug, 404 `character_not_found` / `character_render_not_found`,
  429, 502 `character_upstream_failed`. Constants `app/core/wow_character.py`.
  Shared Blizzard HTTP (`services/wow/blizzard/`: token cache, send, error
  class) is also what the auction client uses.
- Stored characters (migration 0054, `services/wow/character/character_store_service.py`,
  for the guild pages): the route goes through `character_lookup_service`,
  which still serves Blizzard's answer (the page never shows stored data) and
  after every FRESH fetch (not an in-process cache hit) writes, in one short
  `unit_of_work` after the Blizzard calls, under a per-character advisory lock:
  - `wow_character` — keyed by Blizzard's character id (a rename moves the
    slug and keeps history; a different live character under the slug is
    marked gone first). `sheet` = the `CharacterResponse` JSON, a render cache
    only (never filtered); a section Blizzard failed to send keeps its stored
    value (`character_sheet_merge.py`). Bump `CHARACTER_SHEET_VERSION` when a
    `CharacterResponse` change makes old sheets mean something else, then the
    `SHEET_SCHEMA_HASH` pin in `tests/test_wow_character_store.py` (it fails
    on any schema change). A sheet of another version or that no longer
    validates reads as None.
  - `wow_character_daily_metric` (one row per character per UTC day, upserted;
    `None` keeps the day's earlier value, never 0) + `wow_character_profession_skill`
    (replaced only when Blizzard sent the professions). Numbers:
    `character_metrics_mapper.py` (statistics 1197 total kills, 1487 killing
    blows, 60 deaths; absent = 0, failed call = None).
  - A 404 marks a stored character `gone_at` (cleared when it answers again);
    nothing is stored for a name Blizzard never answered. Other failures set
    `last_error`. A storage error is logged and never breaks the page.
  - `purge_wow_character_metrics` (daily, always on): rows older than 400 days,
    each character's newest kept. Tests: `tests/test_wow_character_store.py`.
  - Guild + recipes (migration 0055): each store upserts the profile's guild
    (`wow_guild`, keyed by Blizzard's guild id, slug unique among live) and sets
    `wow_character.guild_id` (`guild_rank` kept only while the guild is the
    same); recipes go to `wow_recipe` (id + name, shared) + `wow_character_recipe`
    (replaced only when Blizzard sent the professions).
- Guild roster refresh (`services/wow/guild/guild_roster_service.py`, job
  `refresh_wow_guild_rosters`, every 30 min, always on): a guild is WATCHED
  while a person looked up a member within 14 days (`last_viewed_at`, set only
  by `get_character(viewed=True)` — the job's own look-ups pass `viewed=False`,
  so a member moving to another guild never starts watching it; a page
  look-up served from the cache still stamps it via `record_view`). Only
  `GUILD_SLUG` is ever due (roster refreshed HOURLY: due 45 min after its last run, half a
  job interval short of the hour so on-the-hour runs never count last hour as fresh
  — `GUILD_ROSTER_STALE_AFTER`; members use the same cut-off; never-asked first): Blizzard
  `/data/wow/guild/{slug}` + `/roster` (namespace `profile-forever-us`, no
  realm), then the members NOT refreshed since that same cut-off through
  `character_lookup_service` 4 at a time, at most 200 member fetches per run
  across guilds (`GUILD_ROSTER_MAX_MEMBER_FETCHES_PER_RUN`; ~11 Blizzard calls
  each, quota shared with AH prices and page look-ups — a big guild finishes
  over later refreshes), then one transaction: member count (entries listed)
  + `character_repo.apply_roster` (members = exactly the roster by Blizzard
  id, with rank — an entry with an unusable slug keeps its member, just isn't
  fetched; members not stored because their profile 404s are skipped).
  Two 404s in a row (`GUILD_NOT_FOUND_ERROR` in `last_error`) or the name given
  to another guild → guild gone, members guildless; other failures, or a
  roster under half readable → `last_error`, roster kept. A guild raising
  unexpectedly is recorded and the run goes on; a 429 ends the run.
  Live: topdeadcenter = 52 on the roster, ~40 profiles answer, ~18 s per run.
  Tests: `tests/test_wow_guild_roster.py`.
- Guild page (`GET /api/wow/guilds/{slug}`, `api/wow_guilds.py`, own per-IP
  limit `GUILD_RATE_LIMIT`/min): stored data only, never calls Blizzard. 404
  `guild_not_found` for any slug but `GUILD_SLUG`, or one never stored. `guild_repo.members`
  joins each member's newest daily metric (level, item level) with a LATERAL
  one-row index read, and names the class from `class_id`
  (`CLASS_NAMES_BY_ID`) — never from the stored sheet; the live guild
  wins over a gone one with the same slug. `refresh_failed` = `last_error` on a
  live guild; a gone guild lists nobody. The character sheet carries
  `guild_slug` so its guild badge links there. Frontend:
  `pages/WowGuildPage.tsx`, `components/guild/`, `lib/guild/guildMembers.ts`
  (filter/sort; a missing value always sorts last, never as 0); search, class,
  level band and sort live in the URL (`GUILD_PARAMS`, defaults left out,
  `replace` so Back skips keystrokes). Tests: `tests/test_wow_guild_page.py`,
  `src/__tests__/wowGuildPage.test.tsx`, `e2e/mocked/wow-forever-guild.spec.ts`.
  Every member name goes through `GuildMemberLink`: bold, class-coloured,
  `size` sm|md|lg|xl (`GUILD_MEMBER_NAME_SIZES`), `onDark` on the banner. Never
  style a name at the call site. The menu item is titled "topdeadcenter".
  The page is tabs (`GuildPageSections`, `data/guild/guildTabs.ts`):
  Home (the Arena first, then heroes, quests, hot races) / Firsts / Titles / Who can
  craft? / Roster / Help each other (all six on the phone too); only the open tab renders, and the skeleton sketches only that
  tab. `?tab=` holds it (first tab left out; retired `?tab=week|arena` =
  `GUILD_LEGACY_TABS` open Home); without it an older link's `recipe` /
  member-filter params open crafting / roster (`board`/`faction` = Home), and
  `useGuildTab` writes the implied tab in so clearing that param stays put
  (`lib/guild/guildTabParams.ts`). Call `useGuildTab` once per page
  (`GuildPageBody`). The tab row is the shared `components/shared/TabList`
  (also the character sheet's stat tabs): reuse it for any new tabs.
  "Who can craft?" cards (`GuildRecipeCard`) show only the best crafter (list is sorted skill-first);
  a per-card "Show N more" / "Show fewer" toggle reveals the rest (`RECIPE_CRAFTERS_VISIBLE`).
  Each card joins our recipe book (`lib/guild/guildRecipeEntries.ts`): Blizzard's recipe id ->
  `recipeSpell` -> `${profession}:${spell}` key, with a same-profession name fallback (Cooking keys by
  food). Matched cards show the recipe's icon and a `RecipeNameLink` (hover = `RecipeTooltip`). The
  link goes to the Recipes page (`recipeHref`), NOT an item page: item pages only exist for gear, so
  cloth/potions/food dead-end at "Item not found". Its `OPEN_RECIPE_STATE` makes the Recipes page
  open the one exact-name match (`exactRecipeMatch`); a typed search never auto-opens.
  Every recipe name elsewhere in WoW Forever (Professions route/options/transmutes, Auction House
  recipe panel, character known-recipe lists) uses `components/recipes/RecipeRef`: give it the
  `RecipeProfession` + spell (null = name only) and it renders the same link + tooltip once the shared
  `useRecipeLookup` store has the book (one load per page), plain text otherwise. Use it for any new
  recipe name; skip smelting (Mining) and recipe items, which the Recipes page doesn't list.
  Roster toolbar (`GuildMemberToolbar`): Name, Class, Level, Sort, all in the URL (`GUILD_PARAMS`).
  Profession is a row of one-tap chips above it (`GuildProfessionChips`: All + each profession
  someone has, icon + count, in the Professions picker's order; `?prof=<GuideProfession id>`;
  tapping the picked chip = All; one sideways-scrolling row on a phone) — the dropdown is gone.
  `withProfession` switches the default (rank) sort to `skill` = the filtered profession's skill,
  highest first (ties: level, then rank); a sort the viewer chose stays; All from `skill` = rank. `skill` with no profession
  becomes Level (`withoutOrphanSkillSort`, in the URL parser and after dropping an unknown
  profession); the Sort select offers it and the Professions header sorts by it only while a
  profession is picked. A link naming a profession nobody has shows everyone. Every
  row (table column and phone card) lists the member's professions (`GuildMemberProfessions`):
  icon, skill "148 / 225" and rank by cap (`PROFESSION_RANK_BY_CAP`: 75 Apprentice … 300 Artisan);
  the filtered profession goes first. Chips are spans, not `<li>`, so a card stays one `li`. Best-by-skill ranking stays on the Arena's profession boards.
  Phone (`mobile/src/features/wow/guild/`, route `(app)/wow-forever/topdeadcenter`): the guild is a subpage (`PHONE_WOW_SUBPAGES`), not a menu row; it opens from the
  character header's guild badge (`CharacterGuildChip`, only for `GUILD_SLUG`; any other guild stays plain text) with `?me=<slug>`. Built so far: the banner
  (flat faction colour, `GUILD_BANNER_STYLES[].color`, no gradient), the tab strip and all six tabs, Home / Firsts / Titles / Who can craft? / Roster / Help each other (the website's order); the tab is `?tab=` (`utils/guildPhoneTab.ts`:
  the website's rule, so a bare link, `?me=`, `?tab=week|arena` and the character badge's link open Home, the phone's default too; an unknown tab opens Home).
  No guild tab is unbuilt, so a guild link is never plain text (`isUnbuiltWowHref` has no guild rule; `GUILD_TABS` is the website's list, used as is). The tab strip is `SegmentedControl isScrollable`, one row that slides sideways with the open tab kept in view, labels on one line. Who can craft? (`guild/crafting/`) is the recipe search kept in `?recipe=` (the website's `useDebouncedSearchParam`, 300 ms; a link's search longer than 60 characters is cut once, with a note): the box with a `used / 60` counter, the matches as cards in a keyboard-safe `FlatList`, the best crafter per card with the rest behind "Show N more", each crafter row opening their character and the profession tag opening its guide. A newer search keeps the last matches dimmed with "Searching…" rather than flashing a skeleton. `searchGuildRecipes` is a `queryFn` (not the shared base query, which drops `Retry-After`): a 429 holds searches back for the wait it names (`useRateLimitHold`, no request is sent, typing is still allowed), then searches the typed words by itself. Pulling to refresh on this tab re-checks the guild only: the search is not refetched, because it answers from the same stored roster and any change of the words searches again (a deliberate gap, not an oversight). The Roster and this tab sit on `renderKeyboardAwareScroll` (`@platform/mobile`) so the search box stays above the keyboard. Recipe icons and links load with the recipe book and the id→spell map only once something is searched (`loadGuildRecipeData`, in-place retry). Help each other (`guild/help/`, code that only runs when the tab opens: `GuildBody` loads it with `lazy(() => import(...))`, and Metro bundles an `import()` inline, so what the route file reads at start-up is what its static imports reach, none of this tab's data): the website's ranking on the phone, `useGuildHelp` (api-client, which the website's `GuildHelpTab` uses too: `rankHelpSlots` / `pickHelpCards` / `helpEmptySlots`; `holdOnRateLimit` is the phone's). Match-type chips stay above the cards; PvE/PvP, Level 60 only and the Made by / Help for pickers fold under "Filters (N)" (open when a link sets one, with a line naming what is set when shut), all in `?help_*=` (a member a link names who isn't in the guild, or isn't a crafter for Made by, is dropped from the route). The cards are a windowed `FlatList` (no Show N more): one per member, slot and type, Best in full, the 2nd best behind one line, the recipe, simulation assumptions and materials behind "Details"; every fold's open state lives in the list (`helpOpenContext`), so scrolling a card out of the window doesn't shut it. Filter changes answer at once and the ranking follows (`useDeferredValue`), the old cards dimmed. `/help` and `/sim` are `queryFn`s that keep `Retry-After`: a 429 holds both reads for the wait it names (a countdown line, announced once, no request sent; a pull to refresh does nothing at all, the guild's own read included, because every guild route shares the server's one limit), then reads again by itself; it is never shown as a failure. A failed `/sim` is a warning banner with Retry over the quick picks; a failed `/help`, recipe load or item/gear load is one panel with one Retry (a Retry asked for during a wait is sent when it ends; the local file loads go at once; a failed pull to refresh over cards already shown is a notice above them). The result count is read out only after the reader changes a filter. Resistance fights is the Help tab's second view, not a section under the cards (a footer after a windowed list of dozens of cards is out of reach): two chips above the match chips, "Upgrades" and "Resistance fights" (`GuildHelpViews`), kept in `?help_view=resist` and `?help_school=fire|nature|frost` (`useGuildResistRoute`, `resistRouteFromParams` / `withResistRoute`; a school with no fight falls back to Fire with a visible note, a school without the view is ignored). It is PvE only and every member in it is at the cap, so the view reads the PvE results whatever `?help_mode=` says (a note says so), hides the PvE/PvP and Level 60 controls, counts neither in "Filters (N)", and its Clear filters leaves the mode alone, so the upgrades still open in PvP; `?help_for=` a member below the cap says they have no fights. The cards are the Help cards, rows and folds unchanged (`resistPicks`; the option adds the "Fire resistance 0 → 10" line, spoken "0 to 10"); the intro, school chips, the fight (boss and raid as a heading, why, what the boss casts, the Forever raids note, "Where the numbers come from") and the two about folds (assumptions, why not shadow or arcane) sit in the list's header, so none is behind the cards. `resistFights.json` is read by `useRetryableLoad(route.isResist ? loadResistFights : null)` in `GuildHelp` (an `import()` in api-client, `loadResistFights`) only when the view mounts, with a skeleton for the fight block, an in-place retry and the intro and chips shown at once; nothing static imports it on the phone (`resistFightsData.ts` is the website's). The simulation failing or held back by a 429 is said by the banner or the wait line, never by "no results"; after a failed refresh (cards still on screen from the last read) the banner says the results are from the last read, in both views (the website never reaches that state). No icons on the boss spells or schools: the icon data has none for them. Not on the phone yet: one guild-wide Retry-After hold shared by Help, crafting, the guild screen and faction standings (each hook still keeps its own wait) — a follow-up. Home
  (`guild/home/`, `constants/wowGuildHome.ts`) is the website's Home in the same order: the shout-out card, the Arena (a sideways tile row per group, results under
  them with a "Change board" button, `?board=`; the faction board loads its own standings with in-place retry, `?faction=`, and asks again when a pull to refresh brings the guild
  again), this week's heroes (stacked, not a strip), Your quests (`?me=` only counts when it is on the roster; without it, or with a stranger, a nudge to look one up) and the hot races (stacked
  duels). One row design for every rank (medal, "Champion" on 1st); the website's podium pictures (Blizzard renders, decorative there) are left off the phone on purpose. A board shows its top
  10 and "Show N more" a step (`GUILD_BOARD_STEP`) at a time. The leaderboard words that were inline on the website (`LEADERBOARD_COPY.list`, `leaderboardNotes.ts`) are `api-client`'s now.
  No refresh button or explainer on the phone (`POST /refresh` stays off it). The roster words, banner chips, detail line and
  title-tier colours and the recipe search's words (`RECIPE_SEARCH_COPY`) are `api-client` (`GUILD_ROSTER_COPY`, `GUILD_NOTICE_COPY`, `guildBannerChips`, `memberDetailLine`); the website imports them, so change them there. The Roster's typed
  search is never written to the route. Tests: `mobile/__tests__/wowGuild*.test.ts(x)`, `api-client/src/__tests__/wowGuildShared.test.ts`.
  Each member's dominant spec (tree with the most points) is shown via `GuildMemberSpec` +
  `lib/guild/memberSpec.ts` → `resolveSpec()`: the tree with the highest `points` from
  `GuildMember.talents` (null = fetch failed; [] = no points yet). Tree data is an index from
  the class talent JSON files: `data/guild/talentTrees.json` (`{classId → [{id, name, icon}]}`).
  The spec column is in the table (hidden below `lg`); a spec line appears on phone cards below
  the class/level details. The backend stores the active set's per-tree point totals in
  `wow_character.talent_points` (nullable JSONB: null = failed, [] = no points, [{tree_id, points}…]);
  updated with `active_tree_points()` from `character_talents_mapper.py` on each fresh fetch.
  Migration 0057. `guild_repo.members()` SELECTs it directly (no sheet decode). Tests:
  `tests/test_wow_guild_roster.py`, `src/__tests__/memberSpec.test.ts`, `e2e/mocked/wow-forever-guild.spec.ts`.
- Each Roster member shows when Blizzard last saved their data: a muted Clock line "Blizzard data
  from X ago · updates when they log out" (desktop table and phone card, `GuildMemberDataAge.tsx`).
  The explainer near "Refresh now" (`GuildBannerFooter`) notes this when `can_refresh` is true.
  `wow_character.blizzard_updated_at` (nullable `DateTime(timezone=True)`, migration 0058) is
  populated from `last_login_timestamp` (ms epoch) on every fresh Blizzard fetch; a fetch without it
  keeps the stored value (like `talent_points`).
  `character_store_service.record()` → `FETCHED_FIELDS` → `guild_repo.members()` →
  `GuildMemberRow.blizzard_updated_at` → `GuildMemberResponse.blizzard_updated_at` → frontend.
  Tests: `test_wow_guild_roster.py::test_blizzard_updated_at_is_stored_from_last_login_timestamp`,
  `src/__tests__/wowGuildMemberDataAge.test.tsx`, `e2e/mocked/wow-forever-guild.spec.ts`.
- Guild link preview: Discord shows `GET /api/wow/guilds/topdeadcenter/preview.png` for the guild page
  (`frontend/src/constants/linkPreview.ts`; unfurlers run no JS, so the backend draws it from the stored
  guild, never Blizzard). 1200x630 PNG (`guild_preview_image.py`, Pillow, bundled Inter in
  `backend/data/fonts/` + its OFL): the banner's diagonal faction gradient, `<Name>`, "Alliance · 31 members ·
  12 at 60", and two top-3 panels (honorable kills, dungeon clears; a board nobody has numbers on gives way to
  Highest level; zeros and missing numbers are never ranked; ranking/format in `guild_preview_boards.py`).
  Bytes are cached in memory per (slug, roster_updated_at, newest member refreshed_at) by
  `guild_preview_service.py`, drawn off the event loop under one lock, `Cache-Control: public, max-age=3600`. Guild not
  stored or render raises (logged) -> 302 to `/link-preview/wow-forever.png`, never an error. No time-relative
  text (Discord caches the image). Colours live in `app/core/guild_preview.py`; `tests/test_guild_preview_colors.py`
  reads `classColors.ts`, `guildBannerConfig.ts`, `medalStyles.ts` and `levelCap.ts` and fails on drift. Tests:
  `tests/test_guild_preview_{boards,image,endpoint,colors}.py` (no DB), `src/__tests__/linkPreviewConfig.test.ts`.
- ONE guild only: the site shows and refreshes just the operator's guild,
  `GUILD_SLUG` = "topdeadcenter" (`core/wow_guild.py`; frontend `GUILD_SLUG` in
  `data/guild/guildConfig.ts`). Every `/api/wow/guilds/{slug}` route 404s any
  other slug even when that guild is stored (character look-ups still store
  other guilds' identity rows so a character keeps its guild name), there is no
  guild search, and `guild_repo.due_for_roster(slug=...)` only ever picks
  topdeadcenter so Blizzard quota isn't spent on other guilds. The sidebar's
  "topdeadcenter" item IS topdeadcenter's page, at `/wow-forever/topdeadcenter`
  (`GUILD_PAGE_PATH`, built from `GUILD_SLUG`; the operator wanted the address
  to name the guild, not say "guild"). The old `/wow-forever/guild` and
  `/wow-forever/guild/:slug` (`GUILD_LEGACY_PATH`) redirect there keeping their
  query (`WowLegacyGuildRedirect`). On a character sheet only a topdeadcenter badge
  links to the guild page; any other guild is plain text. Never re-add a guild
  finder or a per-slug guild page — the operator asked for topdeadcenter only.
- The guild page is a guild HALL, not a dashboard (operator: "fun and something
  guild members want to participate in"). Order: heraldic banner
  (`GuildSummary` — faction gradient, guild master, totals chips from
  `lib/guild/guildTotals.ts`), the shout-out, "This week's heroes" (`guildHeroes.ts`, label
  says "last 7 days" from `gains_window_days`, never "resets"), "Your quests"
  (`guildQuests.ts`, needs `?me=`; else a one-line nudge), "Hot races"
  (`guildHotRaces.ts`, relative gap ≤ 0.5), "Hall of Titles" (rarity-tier
  medallions from `data/guild/titleTiers.ts` — poor…legendary, `guild-shine`
  sweep on epic/legendary only, off under `motion-reduce`; each card names the
  closest challenger via `guildChase.ts`), "The Arena" (leaderboards; podium
  "Champion" ribbon), recipe search, then the collapsible "Roll call". Copy
  lives in `data/guild/guildHallCopy.ts` and title flavour in `guildTitles.ts`.
  Never invent gold, achievements, guild ranks or past winners — we have no
  data for them. Tests: `wowGuildHallLogic.test.ts`, `wowGuildHall.test.tsx`, `wowGuildFirsts.test.tsx`.
- Auction House "Refresh now" (next to "Prices from Blizzard … · updated X",
  `components/auctionHouse/AuctionPriceFreshness.tsx` + `components/prices/PriceRefreshButton.tsx`,
  `hooks/usePriceRefresh.ts`): `POST /api/wow/prices/refresh?server&faction` (same params as
  GET prices) refreshes ONE house. The claim
  (`price_refresh_now_service.claim` -> `price_feed_repo.claim_refresh`) is one atomic UPDATE
  of `WowPriceFeed.checked_at`, refused inside `PRICE_REFRESH_COOLDOWN` (10 min, counted from
  ANY ask for that house: the scheduler, a failed try, another click; per house; safe across
  the 2 uvicorn workers). The same UPDATE records the click (`refresh_requested_at`);
  the API NEVER downloads Blizzard's auction data (the API was OOM-killed doing it) — it asks
  the scheduler for the `run_wow_price_refresh_requests` job (`hand_to_scheduler`), which
  runs `run_requested` -> `refresh_house` (same advisory lock as `refresh_all`) and clears the
  click. Auction payloads are streamed (`ijson`, `blizzard_stream.py`), never held whole.
  Answers: 202 `started` (the scheduler picks it up within `TICK_INTERVAL_SECONDS`), 200
  `cooldown` (+ `retry_after_seconds`), 200 `refreshing` (the lock is held, e.g. a scheduled
  run; peeked through `pg_locks` so it never makes that run skip, no cooldown spent), 503
  `price_refresh_disabled` when `WOW_PRICE_REFRESH_ENABLED` is false (or
  `price_refresh_unavailable` when the scheduler isn't running; the click's cooldown is handed back), 404 when the game isn't
  seeded, 429 past 5 per 10 min per IP. `GET /api/wow/prices/refresh` is the polled state
  (`Cache-Control: no-store`; `fetched_at`, `source_updated_at`, `refresh_available_at`,
  `refresh_failed_at`), because GET prices is cached for 10 min. Outcome (`prices/priceRefresh.ts`):
  `fetched_at` moved + `source_updated_at` moved = new prices (`loadFreshWowPrices` re-reads
  with `Cache-Control: no-cache` into the `getWowPrices` cache); only `fetched_at` moved =
  "Blizzard hasn't published newer prices yet — try again in ~N minutes" (inline note + error
  toast, `@platform/ui` has no info toast); only `refresh_failed_at` moved = failed. Shares
  `lib/refreshCooldown.ts`, `data/refreshCooldownCopy.ts`, `hooks/useRefreshCooldown.ts` and
  `hooks/useRefreshWatch.ts` with the guild button (the cooldown hook ticks by the minute and counts a server "cooldown" answer from this device's clock). A click shows loading at once, re-reads the state to take its baseline, then POSTs; "cooldown", "nothing newer" and "already running" are neutral inline notes, not error toasts. A run that loses the lock or crashes before storing hands the cooldown back (`price_feed_repo.release_claim`, conditional on the claim's own stamp) and records the failure. The page keys the button by house; walking away mid-refresh runs `finishPriceRefresh` so that house's prices are re-read past the cache. Tests:
  `tests/test_wow_prices_refresh_now.py` (the service is in `_UOW_CONSUMERS` in
  `tests/conftest.py`), `__tests__/wowPriceRefreshButton.test.tsx`,
  `e2e/mocked/wow-forever-auction-house-refresh.spec.ts`. Page tests that mock `wowPricesApi`
  spread `refreshApiStub` from `test/auctionPricesStub.ts` (no button renders).
- Guild member names (every one, via `GuildMemberLink`) pass router state `{backTo, backLabel}` (`types/shared/backLinkState.ts`); the character page reads it through `parseBackLink` (`lib/shared/backLinkState.ts`, only `/wow-forever...` paths) so its back arrow returns to the exact guild URL, kept through a lookup and the recent-character redirect. A new link to a member must use `GuildMemberLink`. Tests: `wowBackLinkState`, `wowCharacterBackLink`, `wowGuildMemberBackState`.
- Guild "Refresh now" (next to "Roster updated …", `components/guild/GuildRefreshButton.tsx`,
  `hooks/useGuildRefresh.ts`): ONLY for the operator's guild — `GUILD_SLUG`
  (`topdeadcenter`) in `core/wow_guild.py`; the guild response carries `can_refresh`
  so the frontend never hardcodes the slug, and any other slug's
  `POST /api/wow/guilds/{slug}/refresh` is a 404 `guild_not_found`. The claim
  (`guild_refresh_service.claim` → `guild_repo.claim_refresh`) is one atomic UPDATE
  of `roster_checked_at`, refused inside `GUILD_REFRESH_COOLDOWN` (5 min, counted
  from ANY ask for the roster: the hourly run, a failed try, another click — safe
  across the 2 uvicorn workers; no migration). Started = 202 and the refresh runs
  after the response (`guild_roster_service.refresh_now` = `refresh_guild` with
  `GUILD_REFRESH_NOW_MAX_MEMBER_FETCHES` and members fresher than the cooldown
  skipped; a crash is recorded as `last_error`, never raised); cooling down = 200
  `{status: "cooldown", retry_after_seconds}`. Per-IP `guild_refresh_limiter`
  (5 per 10 min → 429). The page reads `refresh_available_at` (disables the button
  and says how long), then polls the guild until `roster_updated_at` or
  `refresh_failed_at` changes and toasts the result. Tests:
  `tests/test_wow_guild_refresh.py`, `src/__tests__/wowGuildRefreshButton.test.tsx`,
  `e2e/mocked/wow-forever-guild-refresh.spec.ts`.
- Guild leaderboards (above the member list, `GuildLeaderboards`): each member
  carries every number of its newest daily metric plus its professions from
  `guild_repo.member_skills` — the newest day that HAS skills (a day whose
  professions call failed stores none). Boards are `LEADERBOARDS` in
  `data/guild/leaderboardConfig.ts`; ranking in `lib/guild/guildLeaderboards.ts`:
  a null number is left off (never ranked as 0), ties share a competition rank
  (1, 2, 2, 4) and read by name, the top-10 cut keeps everyone tied at it.
  "Fewest deaths" and "Item level" rank level-60s only (total deaths counts
  every death, so a fresh alt would win). `?board=` picks the board, `?me=`
  (set by the character page's guild badge) marks the viewer's row "You" and
  pins it under the top 10; the member filters keep these params and vice
  versa.
- Guild gains boards (picker group "This week"): each member also carries a
  `baseline` from `guild_repo.members` — their newest stored day at or before
  today − `GUILD_GAINS_WINDOW_DAYS` (7), else their earliest day; always older
  than their newest day, and None for one stored day or when nobody looked
  them up within the window. Gain = newest − baseline, clamped at 0; a zero
  gain isn't ranked (counted in a footer), nor is a member with no baseline
  ("needs a second lookup"). Each row says "since <baseline day>" — tracking
  began 2026-11-12, so spans differ per member until a full week builds up.
  First to 60: the Level board is retired (everyone reached 60); the Race to 60 is a hand-entered first in `data/guild/finishedRaces.ts` (`FINISHED_RACES`, shown on the Firsts showcase with the milestones, no date: none is recorded; add a race by adding a row). Anything everyone reaches in the end is NOT a board: "Dungeons cleared" and all twelve "Professions" boards (`prof-*`, with their group chip) were removed from `LEADERBOARDS` (the profession ones earn no title: see Guild firsts); boards stay for ongoing counts (PvP kills, item level, deaths, exalted, "This week" gains). With no `?board=` the Arena opens on `defaultBoard(members)`: the first non-faction board in `LEADERBOARDS` that ranks anyone (never an empty board; Item level has few numbers, so it is often Fewest deaths), else the first board. Not built: other first-to races (Forever's achievements have no level achievement),
  raid attendance (Blizzard has no data), mounts/pets (account-wide vs
  per-character unresolved).
- Guild faction standing board ("One faction's standing", Reputation group):
  each stored daily metric row keeps the character's standing per faction in
  `wow_character_reputation` (tier 0-7, value/max within the tier; replaced as
  a set only when Blizzard sent the reputations, like profession skills), with
  faction names once in `wow_faction` (upserted on store; RESTRICT FK). No
  `value <= max` CHECK on purpose: unverified at Exalted, and a failed CHECK
  would break character lookups. `GET /wow/guilds/{slug}/reputations?faction=`
  (`guild_reputation_service`) reads each live member's newest day that HAS
  standings; it lists the factions members have met (most members first) and
  everyone's standing with one, falling back to the first for a missing or
  unknown id (the frontend then rewrites `?faction=` from `currentData`, never
  `data`, which is still the last faction's answer while loading). Ranked by
  tier, then value (`standingScore`); the row shows the tier name with
  "value / max" underneath.
- Dungeon boards count final-boss kills only, never dungeons entered (owner, 2026-12-12): "Dungeons completed"
  (`dungeon_kills`, the sum) and "Most farmed boss" (`top_boss_kills` + `top_boss_dungeon`). Untracked wings can't
  count. The banner, the link-preview card and the character page's total use the same sum.
- Arena board picker (`GuildBoardTiles`): every board is its own tile under its category, naming its leader
  (`boardLeader`); a sideways row per category on a phone. No category chips or dropdown; a tap scrolls to the
  ranking when it is off screen (`utils/revealBelow.ts`). The phone app keeps its own picker.
- Guild leaderboard look (`GuildLeaderboardList`): one `<ol>` in rank order —
  `splitPodium` puts the leading entries ranked 1-3 (by rank, never position;
  capped at 3 cards) on podium cards, the rest are rows. On `sm+` the list is a
  3-column `grid-flow-row-dense` grid: card 1 at `col-start-2`, 2 left, 3 right
  (`PODIUM_SLOTS`), rows `col-span-3`; on a phone it stacks 1-2-3. Medals:
  `GuildRankMedal` (sr-only "2nd place (tied)"). Names use `CLASS_COLORS` via
  CSS vars (`memberClassStyle` + `CLASS_NAME_TEXT`); light values are darkened
  for 4.5:1 on white. Bars (`barPercent`, value / leader) only on boards with
  `showBar` (off for fewest-first and faction standings). The picker is
  category chips (`aria-pressed`; a chip picks its group's first board) plus
  "Rank members by" listing only that group.
- Arena podium renders (`GuildPodiumRender` on every top-3 `GuildPodiumCard`): Blizzard's render via
  the existing `GET /wow/characters/{slug}/render.png` (cached, own rate limit). 1st (every tied 1st
  too) gets the tall `PODIUM_RENDER`, 2nd and 3rd the smaller `PODIUM_RENDER_RUNNER_UP`, so 1st still
  stands tallest. Decorative (`alt=""`, the name is beside it); a silhouette when the image fails. A
  board switch costs up to three image requests.
- Guild shout-out card (`GuildShoutout`, top of the Home tab): one member, named by slug in
  `data/guild/guildShoutout.ts` (`GUILD_SHOUTOUT`, with the badge text), shown with a heart badge.
  Renders nothing when that slug isn't on the roster. Change the member or badge there.
- Guild firsts (milestone titles, `GuildFirsts` on its own "Firsts" tab, right
  after Home: operator said Home had too much; the tab label shows a small orange dot
  while any first is New, via `TabList` `badges`/`anyNewFirst`): the FIRST member we see reach a milestone
  everyone reaches in the end keeps it for good — only `all-dungeons` (every
  clearable dungeon: `clearable_dungeon_count()`, 25 of the 35 in
  `character_dungeon_table`, the rest have no statistic id and can never be
  cleared; `app/core/wow_guild_milestones.py`). Profession firsts ("first to
  300") were removed on the operator's say-so ("not that impressive, first to 60
  is a good one"): migration 0063 deleted their rows and narrowed the CHECK
  (its downgrade can't restore the rows); don't re-add them. Persisted in
  `wow_guild_milestone` (migration 0062): unique `(guild_id, milestone_key)`,
  so a claim is one atomic `INSERT ... ON CONFLICT DO NOTHING` in
  `guild_milestone_repo.claim` (True only for the winner; two members landing
  together can't both win). `character_store_service.record` calls
  `guild_milestone_service.record_reached` inside the transaction that stores
  the day, reading back the STORED row (a number Blizzard didn't send never
  claims). `first_seen_day` is the day the site first saw it (members are only
  seen when looked up), never claimed to be the real day. A holder who leaves
  the guild keeps the row (the character FK cascades only on delete) but gets
  no card and the goal is not offered again. Migration 0062 backfills from
  stored history (earliest day, tie: earlier `created_at`; guilded characters
  only). The guild response carries `milestones` (key, slug, first_seen_day);
  the frontend defines them in `data/guild/guildMilestones.ts` (title, icon,
  "first to ...", goal; `tests/test_wow_guild_milestones.py` checks its keys
  against the backend's). `lib/guild/guildFirsts.ts` builds the showcase:
  claimed newest first, then `FINISHED_RACES`, then "Up for grabs" (goals with
  no claim at all: once Dungeon Delver is claimed nothing is up for grabs and the
  list is hidden). A card is stacked, not three squeezed columns: header (medallion,
  title, "first to ..." label), holder row (name + render), flavor, "First seen";
  the grid is 1 column, 2 from `lg`. A first is "New" for `GUILD_FIRST_NEW_DAYS` (7); a card
  with no day (Race to 60) shows no date and is never new. Each holder also
  gets the milestone as a permanent legendary title (`milestone: true`, "First"
  pip, sorted before every board title, never skipped for ties, not weekly).
  `GuildFirstsSkeleton` mirrors the section. Adding a milestone: backend key +
  the CHECK constraint (new migration) + a `GUILD_MILESTONES` row.
- Guild titles (`GuildTitlesStrip` above the leaderboards, `GuildMemberTitles`
  by each name in the member table/cards): `awardGuildTitles(members,
  milestones)` first lists the milestone titles above, then
  ranks every board with `rankBoard` and gives its `GUILD_TITLES` entry (board
  id → title, lucide icon, "earned for") to the rank-1 entries; ties share it.
  No title when fewer than `GUILD_TITLE_MIN_RANKED` are on the board, the lead
  is 0 (fewest deaths excepted), or everyone/too many (`titleTieLimit`) tie —
  those are listed as skipped. A member shows one badge (milestones, then
  all-time, then "This week" — dashed) and "+N" (a 44px disclosure button).
  None for the faction board (separate fetch). Never reuse a real in-game
  title or rank (no "Warlord"). Labelled "Not in-game titles"
  (the note also says milestone firsts are given for keeps).
- Guild recipe search ("Who can craft this?", above the leaderboards,
  `GuildRecipeSearch`): `GET /wow/guilds/{slug}/recipes?q=` — a server-side
  ILIKE (LIKE wildcards escaped) over `wow_recipe.name`, limited to recipes a
  LIVE member of the guild knows (`recipe_repo.guild_recipes_matching` /
  `guild_crafters`); gathering and Fishing (`GUILD_RECIPE_EXCLUDED_PROFESSION_IDS`)
  are never searched. 2–60 chars (a blank-after-trim query is a 422), up to
  `GUILD_RECIPE_RESULT_LIMIT` recipes + `truncated`. Each crafter's skill comes
  from `guild_repo.member_skills` merged by (slug, profession id); crafters sort
  highest skill first. A gone guild finds nothing. `?recipe=` holds the search.
  `wow_recipe.id` is the SkillLineAbility id, not a spell id. Tests:
  `tests/test_wow_guild_recipe_search.py`.
- Guild help tab ("Help each other", `GuildHelpTab`): `GET /api/wow/guilds/{slug}/help`
  returns every live member's stored sheet slimmed down to equipped slots (slot,
  item_id, name, item_level, inventory_type, enchantments, permanently_enchanted)
  plus recipe ability ids and profession skill rows. The frontend computes two kinds
  of match entirely client-side (scoring + crafting data are TypeScript; not ported to Python):
  **enchant matches** (`lib/guild/guildEnchantMatches.ts`) — a crafter knows an
  Enchanting recipe for a slot the beneficiary wears unenchanted (no PERMANENT enchant,
  `isPermanentlyEnchanted`: a Spellstone, oil, stone, poison or imbue sits in
  `enchantments` but leaves the slot open; a sheet without the flag counts any line) AND it adds
  something the beneficiary's class uses: the tooltip text is read into stats
  (`lib/guild/enchantEffect.ts`, rules in `data/guild/enchantEffectConfig.ts`; Minor
  Haste reads as attack and casting speed; procs, gathering, movement speed, threat,
  stealth and slayer enchants are left out) and valued with their weights
  (`guildHelpWeights`: spec Level 60 weights from talents, else class leveling weights;
  flat weapon damage as DPS on the worn weapon's speed, `enchantValue.ts`). Anything
  worth more than nothing is offered, so every empty enchant slot gets its Best and
  2nd best (operator, 2026-12-14, a Warlock seeing 3 cards with 19 pieces unenchanted:
  the old one-point floor dropped Stamina boots and armor cloaks). +7 Strength stays
  out for a Warlock (worth 0). The gain is told in main-stat points like gear;
  under `SMALL_GAIN_POINTS` (1) it reads "Small: worth +0.4 …" in a muted chip
  (`isSmallGain`), and enchant cards are ordered by gain (`compareHelpMatches`), so
  small ones sit below big ones. On equal
  worth the wearer enchanting it themselves wins, then the highest-skill enchanter;
  **gear matches** (`lib/guild/guildGearMatches.ts`) — a crafter knows a recipe
  that creates an item scoring ≥ `UPGRADE_THRESHOLD_PCT` (2%) better than what
  the beneficiary wears (`guildHelpWeights`: their spec's weights, else leveling),
  deduped to the biggest gain per (beneficiary, slot) and listed biggest first.
  The card tells the gain in points of the wearer's best main stat ("Worth +4
  Intellect", `bestMainStat` / `mainStatPoint`), never a percent: a percent blows
  up when the worn item has stats the spec doesn't use (operator, 2026-11-17).
  Under one point is dropped. A craft with a
  lower item level than the worn piece is never offered, whatever it scores
  (operator, 2026-12-17: the weights barely count Stamina, so weaker pieces were
  being recommended). A member's own recipes count
  for their own gear ("can make this themselves" on the card); on an equal
  upgrade, making it yourself beats asking a guild mate (operator, 2026-11-16).
  A card is one member + slot + type and shows the **top two recipes** (operator,
  2026-12-14: "best, then 2nd best"): Best, then 2nd best (materials behind "Show
  materials"; "Same gain" when `GuildMatch.score` ties; "No other option"), each
  gain measured against the worn item. Cards are ordered by their Best
  (`lib/guild/selectHelpMatches.ts`). There is no cost filter (removed
  2026-12-14, operator: nobody would use it); each option still shows its material cost.
  Both use `recipeSpell()` to map
  the SkillLineAbility id from the sheet to the crafting JSON's spell id.
  **Armor kits and quest / vendor enchants** share the enchant cards (`applierMatches`):
  Leatherworking kits (Chest, Gloves, Legs, Boots), the Lesser Arcanums and Arcanums,
  the Zul'Gurub head / leg enchants, the Zandalar Signets and the Argent Dawn Mantles.
  Their facts are generated, never hand-written: `python -m
  scripts.wow_enchant_appliers.build` writes `data/guild/enchantAppliers.json` (part of
  `wow_refresh`; each entry has its `source`, each left-out enchant its reason). An
  item not in the Forever client is left out. `confirmed: false` (Zul'Gurub, Signets,
  Mantles: Classic data only) reads "Availability in Forever not confirmed". Same stat
  weights, value-above-zero and small-gain rules; the wearer's level and class and the
  worn item's level must allow it. A kit names the guild member who knows its recipe,
  or says nobody makes it. On equal worth: own craft, guild mate, confirmed outside
  source, unconfirmed, kit nobody makes (`compareEnchantOptions`). The sim doesn't run
  these: a simulated enchant card names them as "Also fits, not simulated"
  (`mergeApplierSlots`). "Made by" leaves out what that member doesn't make.
  A worn, unenchanted enchantable slot with no card is listed under the cards with why
  (`emptyEnchantSlots`): nothing exists (or not at their level), nothing helps them, or
  nobody in the guild makes it. Scopes, spikes, chains, counterweights and other weapon
  additions are not covered yet, so ranged slots say nothing.
  **Simulated cards** (PvE, level 60): `GET .../sim` holds every upgrade and
  trade-off per member and slot (`lib/guild/sim/`). A member is ranked by it only
  when they have results for the gear they wear now and nothing is left out of
  every number (no worn effect or partly modelled ability — `splitSimMembers`);
  everyone else keeps quick picks, with a note saying why. An effect of the NEW
  item that's left out is listed on the option, and crafts judged no upgrade with
  one are named in the member's note. A result that rests on an assumption says so
  (`assumed` on an option and on what the member wears: `GuildSimAssumptions`), and
  crafts the sim can't run at all (`not_counted.crafts`, from the runner) are named as
  not compared on the slot's card, or in the member's note when it has none. The
  sim judges a gain under 0.5% no upgrade; the endpoint still serves those for
  enchants, and the page shows one only on a slot worn unenchanted with no metric
  worse (`showsSimOption`), below the upgrades, as "Small: +0.3% DPS" — so an empty
  enchant slot never shows nothing. PvP and below 60 are always quick picks,
  and with nothing stored the tab is as without the endpoint.
  **Resistance fights** (PvE): a section of its own under the cards
  (`GuildResistSection`), one school at a time (Fire / Nature / Frost chips), from
  `GuildSimMember.resistance` (`simSlotOptions(..., school)` / `resistPicks`): the
  boss fight with each spell's source and the section's assumptions come from
  `api-client/src/wow/data/guild/resistFights.json`, the same file the sim runs. Each
  option says the resistance it gives ("Fire resistance 0 → 10"). The tab's filters
  apply; only members ranked by the sim appear.
  Filter chips (All / Enchants / Gear upgrades), a "Made by" crafter picker and a
  "Help for" member picker use `?help_type=` / `?help_by=` / `?help_for=` URL params
  (`helpFiltersFromParams` / `buildHelpParams`). Made by passes that one member as
  `crafters` to both compute functions, so their best offer per slot shows even where
  a guild mate's would win the dedup (operator, 2026-11-17), with an "N members could
  use something X makes" line. AH prices show per-reagent and total estimated cost.
  PvE / PvP chips (`?help_mode=pvp`, default PvE) pick the weights: PvP runs the
  member's PvE weights through `pvpWeights` (Stamina = best main stat x
  `PVP_STAMINA_SHARE`, never lowered), an estimate built from Classic PvP guides
  (`data/guild/guildHelpPvp.ts`). WoW Forever has published no stat weights, PvE or
  PvP, so both modes say the weights are Classic (`GUILD_HELP_TEXT.weightsNote`);
  swap in Forever numbers when they exist (operator, 2026-11-17).
  Backend: `services/wow/guild/guild_help_service.py`, repo: `guild_repo.member_sheets`.
  Tests: `tests/test_wow_guild_help.py`.
- Wording the phone reuses is `data/character/characterCopy.ts`, never typed in a component. Shared colour
  rules name a tone (`types/shared/toneName.ts`: `standingToneKey`, `skillColorKey`) and each app picks the
  colours (the website's standing classes: `web/standingClasses.ts`).
- Phone: `mobile/src/features/wow/character/` (hub `/character`, sheet `/character/[slug]`: picture, gear,
  stats). The hub opens a sheet only after Blizzard answers and never redirects to the newest name (Back would
  skip the hub). `useFollowSelectedCharacter` is mounted in the phone's WoW layout. Item quality and tone
  colours: `mobile/src/constants/wowQualityColors.ts` / `wowToneColors.ts` (4.5:1 tested).
- Frontend: `pages/WowCharacterPage.tsx`, `components/character/`,
  `lib/character/`. Names are remembered per browser only after a successful
  load (`mga.wowForever.character.v1`, 5 max); `/wow-forever/character`
  opens the newest as it was on arrival (`useNewestCharacterOnOpen`: another
  tab's lookup never moves a page already open). Gear is a paper doll (`PAPER_DOLL_*` in
  `data/character/characterConfig.ts`; `CharacterSlotRow`: the web card stacks the tooltip one line each as the game does -
  binding, type, damage, armor, stats, enchants, "Equip:" lines - always visible; only set, requirements,
  durability and flavour are a dropdown, closed by default); "Use for MGA's pages" writes the
  character's faction, class, level **and slug** (`characterSlug`, nullable,
  absent in older saved values) to `usePlayerSettings`; the Auction house reads
  the slug to compare items with that character's gear.
- Stats panel (`CharacterStatsPanel`, lines from `lib/character/characterStats.ts`):
  Blizzard's own totals from `/statistics` — never recomputed. Retail
  leftovers (mastery, versatility, lifesteal, avoidance, ratings) are dropped
  in the mapper. Weapon damage only for a hand that holds a weapon (Blizzard
  reports an unarmed off hand behind a two-hander). Green "+N" = effective −
  base (gear, talents, buffs). Haste, expertise, penetration show only when
  non-zero; run speed only when not 100%; mana regen only for mana users.
  Armor/Defense live in the Defenses tab only. A failed `/statistics` call
  gives `stats: null` (logged, not cached) instead of failing the sheet. Tab default by class (casters Spell,
  hunter Ranged, else Melee); a picked tab is remembered
  (`mga.wowForever.character.statsTab.v1`). `stats: null` = Blizzard has none
  yet. Tests:
  `tests/test_wow_characters.py`, `src/__tests__/wowCharacterPage.test.tsx`,
  `src/__tests__/wowCharacterStats.test.ts`, `e2e/mocked/wow-forever-character.spec.ts`.
- Talents (`CharacterTalentsPanel`, `lib/character/characterTalents.ts`):
  `/specializations` keeps only each talent's id + rank per saved set (active
  first, empty sets dropped); names, icons and rank text come from the talent
  calculator's own tree files (same Blizzard ids), loaded with `useTalentClass`.
  Drawn as the game's talent frame, read only (`CharacterTalentTreeView` /
  `CharacterTalentCell` on the calculator's shared `TalentTreeCard`,
  `TalentCellFace`, `TalentTreeSkeleton`): three grids side by side, tabs
  below `lg` opening on the main tree (`lib/talents/mainTree.ts`); a click or
  tap opens the talent's rank text under the trees (again / Escape closes),
  never adds or removes a point. Point split in the class's tree order. "Open in the talent
  calculator" links `?b=2-…&lvl=<level>` only when `isLegalBuild` holds and the
  level has the points — otherwise a note says why. `talents: null` = the call
  failed (logged, not cached; the sheet still shows); a 404 = no points yet
  (`groups: []`). Unknown ids are counted in a footnote, never guessed.
- Professions (`CharacterProfessionsPanel`, `lib/character/characterProfessions.ts`),
  between Stats and Talents: `/professions` gives each profession's skill, its
  rank's cap and the known recipes (`{id, name}`). The id is the client's
  `SkillLineAbility` row (Bolt of Linen Cloth = 2359), NOT the spell (2963):
  `recipeSpell` maps it through `data/character/recipeSpells.json`
  (`scripts.wow_professions.abilities`, in the refresh, which also writes `data/professions/crafting/recipeItems.json`: every recipe item's tooltip data, with the reagent names once, so a tooltip reads that one ~250 KB file; only the phone's Professions and Recipes screens bundle the crafting files, which `wowBundledData.test.ts` counts). Test fixtures must use
  ability ids, or a coincidental spell-id match colours the wrong recipe. Main
  and secondary groups; one card open at a time, a card opens only when it
  lists more than one entry (Fishing knows just "Fishing"). A crafting
  profession's recipes are coloured at the character's skill from its recipe
  file alone (`useCraftingRecipes`, loaded when the card opens; `recipeColorAt` on
  `skillColors`): Orange / Yellow / Green / Gray groups, then "Other" for ids
  not in the file and for `NOT_A_RECIPE_SPELLS` (Disenchant gives no
  skill-ups). Cooking has no spell-id join yet (`foods.json` is keyed by food
  item), so it and any other non-crafting profession list their recipes
  uncoloured — never matched by name. Each open card links our guide
  (`?p=<guide>`, plus `&skill=` for crafting guides). Blizzard ids map to
  guides through `PROFESSION_SKILL_LINES`. `professions: null` = the call failed
  (logged, not cached); a 404 = none learned (empty lists).

- Reputation (`CharacterReputationPanel`, `lib/character/characterReputation.ts`),
  after Professions: `/reputations` gives each faction met with its standing
  (`tier` 0 Hated … 7 Exalted) and progress (`value` / `max`; `max` 0 = at the
  cap, so no bar or numbers). Grouped under the game's reputation-pane headers
  from `data/character/reputationGroups.json` — **GENERATED** by
  `python -m scripts.wow_reputation.build` from Forever's own Game Data API
  (`reputation-faction` index, header `side` from `player_faction`; runs in the
  data refresh). The character's side first, then shared headers
  (Steamwheedle), then the other side; a faction under no header, or newer than
  the file, goes in "Other" — never dropped. First header open, others open
  beside it. A Steamwheedle town at Hostile or worse warns its guards attack.
  `reputations: null` = the call failed (logged, not cached); a 404 = none met.

- PvP (`CharacterPvpPanel`, `lib/character/characterPvp.ts`), last on the
  sheet and closed by default (`CharacterCollapsibleSection`; the heading
  carries "Unranked · 21 honorable kills"). `/pvp-summary` gives `pvp_rank` and
  honorable kills; deaths to players (statistic 1501), to the other faction
  (318) and the continent with the most kills (1458, name in `description`)
  come from `/achievements/statistics`, read by id
  (`character_achievement_statistics.py`). A statistic the character never moved
  is absent = 0; the whole pane failing = those fields null (left out of the
  list), never 0. Rank shows "Rank N" with no title until a ranked Forever
  character shows its scale. `pvp: null` = the summary call failed (logged, not
  cached); 404s = zeros. Empty-section notes use `CharacterSectionNote`.

- Collections (`CharacterCollectionsPanel`, `lib/character/characterCollections.ts`),
  after PvP and closed by default ("2 mounts, 4 pets"): names only, A–Z, one
  line per mount or pet species ("Pachimari ×2" when learned twice). Blizzard
  may share these account-wide, so they are never compared between guild
  members. `collections.mounts` / `.pets` null = that call failed (logged, not
  cached, the other list still shows); a 404 = none (empty list).

- Dungeons (`CharacterDungeonsPanel`, `lib/character/characterDungeons.ts`),
  before PvP and OPEN by default ("8 of 25 tracked done"): every dungeon/wing,
  Classic and Forever's own, in level order. Done = the final boss's Blizzard
  "Boss Kills" statistic (category 14821) is above zero; kills = the larger of a
  boss's ids (Rivendare is counted under two; the build fails if one row's ids name
  different bosses), never the sum. Cathedral = Mograine (1093): Whitemane's id is
  retail's map 1001. Wings
  whose last boss has no statistic (SM Graveyard/Library/Armory, DM East/West,
  Strat main gate, four Forever dungeons) show "Not tracked by Blizzard" — never
  "Not done". The list is `backend/data/wow/character_dungeons.json`, built by
  `python -m scripts.wow_character_dungeons.build` (curated in
  `scripts/wow_character_dungeons/dungeons.py`; fails if an id stops being a
  Boss Kills statistic in the client; Classic levels from `classicDungeons.json`,
  Forever ranges hand-entered; in `wow_refresh`). "Fits you now" = not done (or not
  tracked), enterable and within 2 levels of the range; below the level to enter = dimmed
  "needs level N". Classic rows link their guide page. `runs` = statistic 932.
  `dungeons: null` = the statistics call failed — never every dungeon "not done".

#### In-game icons (`GameIcon`)

- `components/shared/GameIcon.tsx` (`icon`, `size` 16/24/32/48, `alt` — "" when
  the name is printed next to it) shows an item/spell icon in a frame ringed in
  the item's quality colour, lazy-loaded; no icon or a failed load = a same-size
  neutral placeholder. An icon whose file id is known: `lib/icons/wowIconUrls.ts` (`fileIcon`,
  `classIcon`, `iconUrl`), which reads only the build in `data/icons/wowIconBuild.json`
  (**GENERATED** beside the map) — pages that need nothing else must not import the map.
  Look-ups by item / spell / profession: `lib/icons/wowIcons.ts` (`itemIcon`,
  `spellIcon`, `recipeIcon`, `professionIcon`; the website's, which loads the map with the import. The phone
  loads it with `hooks/useWowIconFile.ts` and passes it to `lib/icons/wowIconLookup.ts`) against
  `data/icons/wowIcons.json` — **GENERATED** by `python -m scripts.wow_icons.build`
  (item → `Item.IconFileDataID`, else its default appearance's icon; spell →
  `SpellMisc`; profession → its SkillLine's icon in `skills`, keyed by
  `data/professions/professionSkillLines.ts`; class → `classDetails.json`; quality from
  ItemSparse. Item, ItemSparse and the appearance tables all take the client hotfix
  cache (`--hotfix-cache`), so an item Forever re-skinned shows the in-game icon, not
  Classic's; the build is pinned in the file). Covers
  the crafting / gathering guides' items and spells, the Cooking ingredients and
  every item in `items.json` (Best gear, Item Compare, item pages) — and every other
  Forever item (all ItemSparse rows), so any page that names an item by id can show its
  icon. Print an item name with its icon via `ItemIcon` / `ItemNameList` / `ItemCountList`
  (`components/shared/`) or `ItemNameLink withIcon`; a name with no id is a data bug —
  make the generator emit the id (skinning `leatherIds`, gold farms `clothId`/`skinId`).
  Classes and professions show their icon wherever they are picked or headed (class
  links and chips, macro / gold class headings, profession picker, gold gathering
  tiles); `SegmentedToggle` options take an optional `icon` (`types/segmentedOption.ts`), drawn at `TOGGLE_ICON_SIZE` (24px, `wowIconConfig.ts`); a `compact` option with an icon stacks it over the name below sm (so skeletons of compact icon grids use 54px phone buttons, e.g. `RecipesSkeleton`).
  Every class drop-down is `components/shared/ClassSelect` (the picked class's icon
  beside a native select; optional `classes` subset and `allOption`) — never hand-roll one.
  Talent trees, talents, racials and pet abilities use `fileIcon` on their generated
  `icon`; `wowPickerIcons.test.tsx` fails if one of those ids isn't published.
- No icon slot is blank: `GameIcon` (web and phone) draws a glyph for its `kind` (`GameIconKind`,
  `gameIconGlyphs.ts`) when there is no art or it fails to load. Pass `kind` where the art can be
  missing. A spell a page draws must be in the map: the advisor's class-quest mounts are listed in
  `data/advisor/valuableSpells.json`, which `scripts.wow_icons.build` reads.
- Images are the client's BLP icons as 64px WebP, uploaded by
  `python -m scripts.wow_icons.publish --to r2` (needs `scripts/.env.r2`;
  skips what's already there) to `wow/{build}/icons/{fdid}.webp`, and served
  same-origin by `GET /api/wow/icons/...` (`app/api/wow_icons.py`,
  `services/wow/icon_service.py`) — works in the Discord Activity and needs no
  CSP change. Both run in `wow_refresh`; publish before the refresh PR merges.
  Never commit the images; never use another site's icon files.
- `WowLegalNotice` (Blizzard trademark + "icons and map art © Blizzard" notice)
  renders once under every WoW Forever page via `withLegalNotice` in `routes.tsx`.

#### Auction-house prices (frontend)

- Nobody types prices: `hooks/useAuctionPrices.ts` (one RTK Query cache,
  `api/wowPricesApi.ts`, `GET /api/wow/prices`) feeds every price on
  the crafting guides, the Cooking route, the food picker + detail ("Buy or
  cook?") and the gold farm cards. Columnar response in copper, mapped once by
  `prices/auctionPrices.ts`. An item the source lacks reads "no auction price",
  never 0.
- **Whose house:** a server's house for one faction (`PriceHouse`, the RTK
  query arg `{ server, faction }`). The server is `DEFAULT_PRICE_SERVER`
  (`pvp`, the only mapped one — `data/priceServers.ts`); there is no server
  picker and no server in any URL until a second server is mapped. The
  faction follows the player's saved faction (`usePlayerSettings`, the World
  Map's `faction`: A → `alliance`, H → `horde`; `prices/priceFaction.ts`).
  `useAuctionPrices(faction?, server?)` reads RTK Query's `currentData`, so a
  house switch never shows the old house's prices. Blackwater (`neutral`) is
  picked only on the Auction house page and lives only in its URL. Every
  surface names the house with `priceHouseLabel` ("PvP · Alliance").
- Every priced surface shows `PriceStatus`: a skeleton, then the credit
  ("Prices from Blizzard (PvP · Alliance AH, US) · updated X ago", plus
  "these may be out of date" past `PRICE_STALE_HOURS`), "No PvP · Alliance
  auction prices yet …" when the house has none, or "Couldn't load prices —
  …" with a retry.
  Prices are US only: there is no price region select, and prices never read
  the server status region (`hooks/useWowRegion.ts`,
  `mga.wowForever.serverStatus.region.v1`, which only server status uses).
- Auction house page (`/wow-forever/auction-house`, `?q=` search, `?house=`,
  replace-history): an "Auction house" Alliance / Horde / Blackwater switch
  (`AuctionFactionSwitch`, `hooks/useAuctionHouseFaction.ts`) — Alliance or
  Horde saves the player faction (every priced page follows) and drops
  `?house`; Blackwater sets `?house=neutral`. Each row: market value,
  cheapest, on sale ("23,980 in 910 auctions", `onSaleText`). Filter/sort is
  the pure `prices/auctionSearch.ts` (default "Most on sale"; 50 browse /
  200 search cap).
- Auction house item tooltip + gear compare: an item's name in `AuctionRow` is
  `AuctionItemName` (a 44px button — hover, or a tap / Enter that toggles; a
  tap elsewhere or Escape closes; it is a non-modal `role="dialog"` popover,
  not a tooltip: Enter moves focus into it, Tab reaches its link, Escape returns
  focus to the name, focus leaving closes it, and keyboard focus alone does not
  open it) opening `components/itemCompare/ItemCompareTooltip` — the
  in-game `ItemTooltipContent` beside "Currently equipped" blocks (side by side
  when wide, stacked on a phone; capped to the viewport and scrollable via
  `useHoverTooltip({ fitToViewport, interactive })`, so a pointer can reach the
  lookup link). The character is `usePlayerSettings().characterSlug`
  (set by CharacterHeader's "Use for MGA's pages"), fetched with
  `useGetCharacterQuery` ONLY while a tooltip is open (RTK cache reused); the
  worn items' stats come from `ClientItemList.byId`, never parsed from
  Blizzard's tooltip text. Pure logic in `lib/itemCompare/`: `comparisonSlots`
  (Blizzard slot per `ItemSlot`: rings/trinkets both, one-hander = main hand +
  off hand only if it holds a weapon, two-hander = both hands, shield/held =
  off hand, ranged/thrown/relic = RANGED), `compareItems` (stat/armor/DPS
  delta, equal omitted), `deltaLines` (green gain / red "−" loss),
  `equippedComparisons`. A worn item missing from the game files, or either
  item with a random "of the …" suffix, shows "stats not known" / "can't be
  compared" — never a guess; effects the game files only count (procs,
  on-use) or an unknown weapon damage add a note, so "No stat changes" is
  never said over something left out, and a note says enchants aren't counted.
  A shield / off-hand item against a worn two-hander compares with it, labelled
  "Replaces your two-hander". Each known block also gets an upgrade verdict
  (`UpgradeVerdictLine`: "▲ Upgrade +12%" / "▼ Downgrade −8%" / "About the
  same" within `SAME_SCORE_PCT` 2%; arrow `aria-hidden`; "by stats" note when
  procs or damage weren't counted; % shown capped at ±100, `formatVerdictPct`)
  from `lib/itemCompare/upgradeVerdict`, scored by `verdictScoring` (via the
  `useVerdictScoring` hook) exactly like Best gear and the AH best-gear badges
  (`rankGear.scorer`: class leveling weights below 60, at 60 the spec saved on
  Best gear via `savedGearSpec`), with a "Scored for …" caption. A two-hander
  against main hand + off hand gets ONE verdict, on the first block, against
  both hands' summed score ("Against your main hand and off hand together"),
  and none if either hand is unknown; an off-hand item against a worn
  two-hander gets no verdict (losing the two-hander isn't scored). An item the
  character's class can't wear (`gearFilters.canWear`; only a known "no" — an
  unknown item type, or a slot no Best-gear card covers (relic, shirt, tabard),
  passes unless the item names other classes) shows one amber "Your level N
  Class can't use this (Type)." line instead of the blocks. Unknown class =
  deltas without verdicts. Thresholds in `data/itemCompare/upgradeVerdictConfig`. No saved character = one hint line + link to
  `/wow-forever/character`. Tests: `wowItemCompare.test.ts`,
  `wowAuctionItemTooltip.test.tsx`, `wowHoverTooltipHook.test.tsx`,
  `wowPlayerSettingsSlug.test.tsx`,
  `e2e/mocked/wow-forever-auction-item-tooltip.spec.ts`.
- Auction house filters (operator: "more robust … icons are too small … more
  filters"): every filter and the sort live in the URL via
  `hooks/useAuctionFilters.ts` (allowlisted params, replace-history, defaults
  left out; `lib/auctionHouse/auctionFilterParams.ts`). Pure filtering is
  `filterAuctionItems` in `prices/auctionSearch.ts` (quality, price range in
  gold, min quantity, min listings) plus a gear group (slot, type, level range,
  "usable by my class" at the cap, `lib/auctionHouse/usableByClass.ts`) whose
  ~600 KB items.json loads only when the Gear group opens or a link already
  filters by gear. Sorts add Most listings, Biggest gap, Highest quality.
  Rows use `GameIcon` at 48px on phones / 40px from sm with a 2px quality
  border. Phone filters open in a bottom sheet built on the shared `Panel`
  (`AuctionFilterSheet`); from sm up an inline panel. Active filters show as
  removable chips; "Show 50 more" paging (restarts only when
  `auctionResultsKey` — house, profession, filters — changes, never on a price
  refetch); amber stale-prices banner; the empty state names the active
  filters. Gold is compared in whole copper (`Math.round`). A backwards price
  or level range stays as typed in the URL and boxes and is read low to high by
  `normalizeFilterRanges` (list + chips); typed numbers are clamped (gold ≥ 0,
  level 1–60). Category filter (`?cat=consumable|trade-goods|gear|recipe|
  reagent|container|projectile|quiver|misc`, `?sub=<subclass id>`; the first
  group in the panel, `AuctionCategoryFilters`): one chip row of categories,
  then that category's subclasses as the game names them (Potions, Elixirs,
  Herb, Cloth ...). Gear is one chip with no subclass row (the Gear group
  below already splits slot and type). Data is `data/items/itemCategories.json`,
  **GENERATED** by `python -m scripts.wow_items.categories [--hotfix-cache PATH]`
  (also run by `wow_refresh apply`): item id -> `<class>.<subclass>` from the
  Forever client's Item table (modern split: Potions 0.1, Herb 7.9, Cloth 7.5),
  weapons and armor folded into `gear`, Quest/Key and "(OBSOLETE)" subclasses
  left out. ~130 KB (~55 KB gzipped), fetched lazily by
  `lib/itemCategoriesLoader.ts` / `hooks/useItemCategories.ts` only once a
  category is picked or a link has `?cat=`; until it loads the list shows the
  skeleton, never an unfiltered list. An item the file doesn't list counts as
  Miscellaneous.
- Auction house "Gear for" card (`components/auctionHouse/AuctionGearFor.tsx`), ON THE PAGE
  under the search, never inside Filters: a class picker (`?class=<class id>`, "Any class" =
  no class filter; the saved class is marked "(you)"; an old `?usable=1` link reads as the
  saved class), a Level box (`?bisLvl=`, empty = saved level; typing a level turns the
  picks on as "any", `lib/auctionHouse/bisLevelPatch.ts`) and the #1/#2/#3 chips. The
  picked class (`gearClassFor`, else the saved one) drives "usable", the top picks and
  their spec (`usableFilterOn` = `usable` or a class).
- Auction house top picks (`?bis=any|1|2|3`, optional
  `?bisLvl=<1-60>`; invalid values ignored, `bisLvl` only with `bis`): keeps
  only AH rows that are one of the top 3 for their slot for the player's class
  at their saved level (else 60; the link's `bisLvl` wins), tagged "#1 Head".
  `lib/auctionHouse/bisPicks.ts` (`computeBisPicks`) reuses `gear/rankGear.ts`
  (`candidates`, `scorer`) and `gearFilters.ts` (`canEquip`) but ranks by score
  alone (no unknown-source penalty); bind-on-pickup and random-suffix items are
  skipped; rings and trinkets are one pool each; two-hand and main/off hand stay
  separate cards (an item on two cards keeps its better rank). Spec =
  `lib/auctionHouse/savedGearSpec.ts`: the one last saved on the Best gear page
  for that class, else the first (read once per class). "BiS" wording only at
  level 60 (`data/auctionHouse/auctionBisCopy.ts`), where the chip names the
  spec too ("Top 3 BiS for level 60 Affliction Warlock", `bisTarget.ts`); below
  it "Top 3 for level N <Class>". At 60 this is the best you can BUY, so it can
  differ from the Best gear page (which ranks raid/BoP drops). `useAuctionBisPicks`
  loads `useGearData` (item list + gear facts) and ranks only while the filter is
  on, memoized on class/spec/faction/level;
  until it loads the list shows the skeleton, on failure `LoadErrorRetry`.
- Auction house profession filter (`?prof=<crafting profession>`, replace;
  `?recipe=<spell id>`, push to set / replace to clear; changing `prof` drops
  `recipe`; `hooks/useAuctionMaterialFilter.ts`): `AuctionProfessionSelect`
  narrows the list to that profession's reagents (`ProfessionAuction` loads its
  crafting JSON; `lib/auctionHouse/professionMaterials.ts` — search caps at 200
  and counts materials with no auctions). `RecipeFinder` (every typed word,
  8 matches, labelled with the yellow skill) opens `RecipePricePanel`: each
  material's market value × count, the total ("at least …" when some have no
  auctions), what the made item sells for, and the difference (`craftProfit`,
  only when everything is priced; enchants make no item). An unknown `?recipe`
  says "wasn't found"; an invalid `?prof` is ignored.
- **Required after any change to an addon in `frontend/addon/<Addon>/`: install it into the
  operator's game yourself** by copying that folder's files into
  `<game root>\_forever_\Interface\AddOns\<Addon>\` (Mac: `/Applications/World of Warcraft/_forever_/Interface/AddOns/`; Windows PC: `D:\World of Warcraft\_forever_\Interface\AddOns\`; `scripts/agent/install-wow-addons.sh` picks the right one; look at the installed
  `## Version` first). Never hand the operator "download and unzip" steps. MGA Prices is the
  exception: its repo `Data.lua` is an empty stand-in, so copy only `MGAPrices.lua`/`.toc` and keep
  the installed `Data.lua`. Then tell the operator: a new or removed file in the `.toc` needs a
  full game restart (`/reload` doesn't load new files); otherwise `/reload`. The local
  `check-addon-installed` Stop hook (operator machine) blocks ending a session while an installed addon differs
  from the repo.
- MGA hub = its own addon `frontend/addon/MGAHub/` (`MGAHub.toc` Interface 16001, `SavedVariables: MGAHubSettings`; `MGAHub.lua`; `Bindings.xml` with `MGA_MENU` + `MGA_SETTINGS`). A key binding may be declared by ONE loaded addon only: the client loads every installed folder's `Bindings.xml`, so the old byte-identical hub copy in each addon folder raised "Binding MGA_MENU was attempted to be loaded more than once" twice per extra addon. Every other MGA addon has `## Dependencies: MGAHub` (Explorer: `MGAHub, MGAWaypoints`), no `MGAHub.lua` and no `MGAHubSettings`; an addon's own binding goes in its own `Bindings.xml` (MGAProfessions: only `MGA_PROFESSIONS`). The dependency loads the hub first, so each addon calls `MGAHub.Register({name, order, menu, settings})` at load. Every site download zips the `MGAHub` folder beside the addon (`lib/addons/zipAddonFolder.ts` adds `data/hubAddon/hubAddonFiles.ts`). `wowMgaHub.test.ts` fails when a binding name is declared in two folders, an addon lacks the dependency, or a folder ships its own `MGAHub.lua`. One minimap button (left = menu, right = settings), key bindings category MGA, one Options > AddOns > MGA page with a section per addon, `/mga`. Slash commands still work and go through the same setters. `scripts/agent/install-wow-addons.sh` also deletes files the repo once shipped in an addon folder and has since removed (never anything else). Every addon window is built from the hub's shared pieces so they all look like MGA Dungeon Quests: `MGAHub.UI.Window` (the game's framed `BasicFrameTemplateWithInset`, title, drag, Esc; `frame.top` = content anchor 34 px down), `UI.Tab` (gold text + held highlight via `.select(on)`, never `[brackets]`), `UI.Scroll` / `UI.ScrollList` (the game's scroll bar for pooled rows; `list.Sync(count, offset)` in each draw) and `UI.Highlight` (row hover). A new window uses these, never its own black box.
- MGA Waypoints addon (`frontend/addon/MGAWaypoints/`, Interface 16001, `## Dependencies: MGAHub`, `MGAWaypointsSettings` saved variable): MGA menu > "Go to..." opens a picker (class trainer, flight master, profession trainers, repair, inn, bank/AH, dungeon doors, named places, a search box; faction + zone/continent/everywhere scope; nearest first) and an arrow, a minimap pin and a World Map pin lead you there; it clears on arrival. Other continent = the nearest boat/zeppelin stop from `travel.json`, else the zone name. `Data.lua` is GENERATED by `lib/waypointsAddon/waypointsAddonDataLua.ts` from the World Map's own `zones.json`, `classicServices.json`, `areas.json`, `travel.json` and the dungeon doors; `npx vitest run src/__tests__/wowWaypointsAddon.test.ts -u` rewrites it (never hand-edit). `/mgawp` is a shortcut (the hub owns `/mga`). Places are Classic data and may sit elsewhere in Forever. Client API assumptions (`UnitPosition` 4th value = continent, `GetPlayerFacing`, `SetRotation`, minimap zoom yards, World Map canvas hooks) have never run in game. Download card `WaypointsAddonCard` on the World Map page. `wowWaypointsAddon.test.ts` runs the Lua under fengari on `src/test/addonLua/wowWaypointStubs.lua.ts`.
- MGA Professions addon (`frontend/addon/MGAProfessions/`, Interface 16001, `## Dependencies: MGAHub`, `MGAProfessionsSettings` saved variable): the Professions page in game. Opens from the MGA menu ("Professions"), the key binding "Open MGA Professions" (its own `Bindings.xml` declares only `MGA_PROFESSIONS`; the hub's two live in `MGAHub/Bindings.xml`) and an "MGA guide" button on the trade-skill window. Window: your professions first, tabs Route / Trainers / Where (gathering only) / Notes; the route starts at your skill (`GetProfessions`/`GetProfessionInfo`, 7th return = skill line id; a typed skill box is the fallback), each row = crafts needed, mats with have/need from bags (+ bank as of your last visit), learned or where to learn, and a mat cost when MGA Prices is loaded (else "Install MGA Prices for costs."). The site's cheapest-route search is NOT ported. A trainer or zone row pins via `MGAWaypoints.SetTarget`, else prints zone and coordinates. `Data.lua` is GENERATED by `lib/professionsAddon/buildProfessionsAddonData.ts` + `professionsAddonDataLua.ts` from the same data the Professions page uses; `npx vitest run src/__tests__/wowProfessionsAddon.test.ts -u` rewrites it (never hand-edit). Match professions on skill line id, never names. Client API assumptions never run in game: the trade-skill window is `ProfessionsFrame` (fallbacks `TradeSkillFrame`, `CraftFrame`), `C_TradeSkillUI.GetBaseProfessionInfo().professionID`, `GetRecipeInfo().learned`, where First Aid sits in `GetProfessions`, `BANKFRAME_OPENED`. Download card `ProfessionsAddonCard` on the Professions page. Tests run the Lua under fengari on `src/test/addonLua/wowProfessionStubs.lua.ts`.
- MGA Drops addon (`frontend/addon/MGADrops/`, Interface 16001, `## Dependencies: MGAHub`, no `Bindings.xml`, `MGADropsSettings` saved variable, GPL `LICENSE` beside the data): a creature's drops in GameTooltip. Hook = `TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Unit)` plus `OnTooltipSetUnit`, added once per creature (`mgaDropsNpc`, reset on `OnTooltipCleared`); npc id from field 6 of the `Creature-`/`Vehicle-` GUID, every client value through `issecretvalue`; attackable non-player units only (critters without data stay quiet). Top 6 drops for your faction, Shift (`MODIFIER_STATE_CHANGED` → `RefreshData`) shows all, a "Random world drops" line, "no drop data" for creatures Classic lacks. Window (MGA menu "Mob drops", `/mgadrops [name]`): name search, a creature's full list. Touches no other Blizzard frame, never reads the combat log. `Data.lua` is GENERATED by `python -m scripts.wow_mob_drops.build` (backend, in `wow_refresh` after the Item build; never hand-edit): every cmangos creature loot table rolled by `wow_item_pages/loot_chances.py::table_drops`, computed separately per faction (condition 6 TEAM), other conditions assumed met and labelled (quest/holiday/buff/item/profession/special), world pools collapsed to one chance, items kept only when the Forever client has them (names and quality from it), drops under 0.5% cut, 40 per creature. About 1 MB, so the site's `data/dropsAddon/dropsAddonFiles.ts` is only imported dynamically (`lib/dropsAddon/loadDropsAddonZip.ts`). Download card `DropsAddonCard` on the Items page. Tests: `tests/test_wow_mob_drops_generator.py`, `src/__tests__/wowDropsAddon.test.ts` (fengari on `src/test/addonLua/wowDropsStubs.lua.ts`), `e2e/mocked/wow-items-drops-addon.spec.ts`. Never run in game: `TooltipDataProcessor` on Forever, `C_Item.GetItemIconByID`, which units `UnitCanAttack` hides.
- MGA Explorer addon (`frontend/addon/MGAExplorer/`, Interface 16001, `## Dependencies: MGAHub, MGAWaypoints`, `MGAExplorerSettings` saved variable): the Legacy "Explorer" challenge (Explore Azeroth 62053 = Explore Eastern Kingdoms 62353 + Explore Kalimdor 62355) in game. Window (MGA menu "Explorer", `/mgaexplore` [next|stop]): continent counts, every zone with explored/total (your continent and zone first, finished last), a zone row opens its unexplored areas, an area row guides. Progress: the achievement API first (`GetAchievementCriteriaInfo` matched on criteria id, else asset = WorldMapOverlay id, else name; a zone another character earned falls through), then `C_MapExplorationInfo.GetExploredMapTextures` matched on each area's current-art overlay offset, else "not known yet". Guidance is MGA Waypoints' arrow (`SetTarget` with kind `explore`); a hard dependency so the zone bounds and yard maths live once, and the site zip carries both folders (plus `MGAHub`). Discovering the guided area moves on to the nearest next one (setting `autoNext`); Waypoints' arrival clear within 60 yd keeps guiding, any other target ends it. World Map (setting `mapPins`, default on): a zone map gets a pin on every unexplored area plus a faint box over its rect (setting `outlines`); continent maps (`MGAWaypoints.CONTINENT_MAPS`) get a count badge per zone with areas left, clicking guides into that zone. Data: `python -m scripts.wow_explore.build` (in `wow_refresh`, after the World Map build) reads Achievement/CriteriaTree/Criteria/WorldMapOverlay/UiMapXMapArt and writes `data/explore/explore.json`; an area's rect = the hit rect (texture rect when empty) of the overlay the zone's CURRENT art draws for the same AreaID over the 1002x668 layer, its spot = the World Map `areas.json` walk spot only when inside that rect, else the rect's middle (about 1 in 9 walk spots sit outside; all of Eastern Plaguelands'). `Data.lua` is GENERATED by `lib/explorerAddon/explorerAddonDataLua.ts`; `npx vitest run src/__tests__/wowExplorerAddon.test.ts -u` rewrites it (never hand-edit). Download card `ExplorerAddonCard` on the Legacy page. Tests run the Lua under fengari on `src/test/addonLua/wowExplorerStubs.lua.ts`. Client API assumptions never run in game: the achievement API's criteria returns in Forever, `earnedByMe`, `GetExploredMapTextures` offsets, the World Map canvas hooks.
- **World Map creature index** (`classicCreatures.json`, **GENERATED** by `python -m scripts.wow_world_map.build` / `--creatures-only`, `scripts/wow_world_map/creatures.py`, cmangos GPL): every named creature or NPC with a Classic continent spawn that `classicServices.json` / `classicQuests.json` don't already place, one row per name + title, spots thinned (40-yard fold, <= 6 per zone). Its own lazy chunk (`worldMap/loadCreatures.ts`), loaded by `useWorldMapData` after the map is ready (never blocks it, failure only logs) and decoded to `data.creatures` (kind `creature`, one POI per spot, `creature-<npcId>-<n>`, search-only: on no map layer). `searchable()` in `search.ts` feeds search, spelling and `findLinkedPoi`. Tests: `tests/test_wow_creatures_generator.py`, `src/__tests__/wowWorldMapCreatures.test.ts`.
- MGA Buffs addon (`frontend/addon/MGABuffs/`, also warns on worn gear at 0 durability, rechecked on `UPDATE_INVENTORY_DURABILITY`; Interface 16001, static: no Settings live in the MGA hub's settings page (a Buffs section, `buildOptions()`; `Settings.RegisterCanvasLayoutCategory` with an `InterfaceOptions_AddCategory` fallback); `/mgabuffs` opens it and the subcommands are shortcuts that go through the same setters, so the panel and chat stay in step. Forever hides ("secret") aura data from addons in some places and `GetAuraDataByIndex` then throws: `buffs()` pcalls each read and returns nil for that unit, and every check that needs its buffs stays silent (never "missing" on a hidden list), with one chat line each time hiding starts.
  generated data): out of combat and alive, a movable icon list (plus a
  mid-screen flash + sound the first time a reminder appears, never on the
  first check after login/`/reload`; a broken flash is reported once and only
  the flash stops) for missing or
  expiring (≤ `/mgabuffs minutes`, default 3) pet (Warlocks who know a summon,
  Hunters who know Call Pet: none out or dead; quiet mounted/on a taxi and 3 s
  after, and for a Warlock with a Demonic Sacrifice buff: Burning Shadow / Fel
  Stamina / Touch of Fire / Fel Energy), class armor (Demon Skin/Armor,
  Frost/Ice/Mage Armor, Inner Fire), Warlock Soulstone from 18 (your stone on a
  groupmate expiring → timed from your cast when the client gives no timer;
  else a ready stone in bags; else none in bags, only once Create Soulstone is
  trained), Warlock weapon stone (Firestone/Spellstone are main-hand weapon
  enchants in Forever, not off-hand items: no temporary main-hand enchant per
  `GetWeaponEnchantInfo` → "Use your <stone> on your weapon" when a stone is in
  bags — found by item NAME ending Firestone/Spellstone via the bag item link,
  the item ids aren't in the export — else "No weapon stone: make ..."; any
  enchant present, oil included, is fine, and one within `minutes` of ending
  warns; needs Create Firestone/Spellstone known; rechecked on BAG_UPDATE and
  the player's UNIT_INVENTORY_CHANGED), Well Fed (quiet while
  eating), and Fortitude / Arcane Intellect (by class: not Warriors or Rogues, so shapeshifted Druids keep it) / Mark of the Wild
  / a Paladin Blessing (any of Might/Wisdom/Kings/Light + Greater; missing only,
  never "running out" — 5-minute buff; Forever's client has no Salvation)
  only when that class is in the group, naming who to ask; Healthstone (none in
  bags, any of the 15 rank/Improved ids: Warlock who knows Create Healthstone →
  make one; anyone else → ask a live Warlock 10+ in the group); and "party"
  (in a group, for each buff you can cast — any client spell id under its names
  via IsPlayerSpell, plus Divine Spirit, caster-only since nobody can see your
  talent — "X missing on Bob, Ann, Lee and N more", out-of-range members
  counted via UnitInRange, dead/offline skipped, mana-only buffs skip Warriors
  and Rogues). Buff/item names and
  ids are checked against the Forever client (Soulstone items 5232/16892/16893/
  16895/16896 → buff spells 20707/20762-20765; 109 of 114 buff foods give
  "Well Fed", the rest "Increased Stamina/Spell Damage/Healing Power").
  **Combat alerts (1.7.0, Warlock only, never tested in game)**: their own big
  movable banner (`MGABuffsAlertFrame`, position `alertPoint`, moved/locked with the
  list, Reset resets both), shown in combat unlike the list; every flash goes through
  `shout()` (the same RaidNotice + sound path, one "can't flash" note per session, `sound`
  setting). Never reads the combat log. Events: UNIT_SPELLCAST_SUCCEEDED (player),
  UNIT_PET, PLAYER_REGEN_DISABLED/ENABLED, PLAYER_ENTERING_WORLD, BAG_UPDATE_COOLDOWN
  (throttled 0.5 s) plus the 1 s ticker; every read goes through `open()`/`buffs()` so a
  throw or `issecretvalue` means "don't know" = silent. Settings `demonalert`,
  `stonecombat` (on), `demonlead` (10-120 s, default 30), `stonelead` (30-600 s, default
  120); slash `demonalert|stonecombat [on|off]`, `demonlead S`, `stonelead S`, `sound [on|off]`.
  *Subjugate Demon* (spells 1098/11725/11726 from the Forever spellbook export; "Lasts up
  to 5 min" at every rank): a successful player cast starts a 300 s timer; the pet's
  Subjugate/Enslave aura expiry replaces it when readable, and the aura also re-adopts a
  demon after `/reload`. Marks at lead, lead/2 and 5 s (flash + sound, once each); banner
  line inside the lead; "Demon broke free!" when the pet is gone 2 s (not through a loading
  screen), "Your subjugated demon died!"; a summon cast (688/697/712/691), no pet after
  the cast, a dead player, or a pet still there 10 s past the expected end clears silently.
  A summoned pet never starts it. *Soulstone in combat* (level 18+, in combat only; the list
  handles out of combat): alert once per availability when no stone of yours is on a living
  groupmate, a stone is in the bags, its cooldown is readable and over (up to a 2 s global
  cooldown is ignored), `IsUsableItem` isn't false and a target exists (your friendly player
  target, else a living in-range groupmate with healer classes first, else yourself only when
  alone; named with the class, never by role); re-arms when it stops being true or combat
  ends/restarts. Your stone on a groupmate counts down at `stonelead`, half of it and 5 s
  (the cast time + 30 min when the client gives no timer). Untested assumptions: the pet
  unit carries a readable Subjugate aura in combat; `sourceUnit` of other players' auras is
  readable in combat; `GetItemCooldown`/`IsUsableItem` work in combat; `UnitInRange` for
  the range; `SOUNDKIT.ALARM_CLOCK_WARNING_3` exists (falls back to the raid warning);
  `RaidNotice_AddMessage` is allowed in combat; a broken demon drops the `pet` unit.
  Prefers `C_UnitAuras.GetAuraDataByIndex`, falls back to `UnitBuff`; a Lua
  error is reported once in chat, not every tick. Download card
  `BuffsAddonCard` on the Macros page (below hover cast, which must stay in the
  first screen). `src/__tests__/wowBuffsAddon.test.ts` runs the real Lua under
  fengari on `src/test/addonLua/wowBuffStubs.lua.ts`. Never tested in game.
- MGA PvP Log addon (`frontend/addon/MGAPvPLog/`, Interface 16001, `## Dependencies: MGAHub`, `MGAPvPLogDB` SavedVariablesPerCharacter = `{version, settings.chat, log, enemies}`): logs hostile players you fight or kill; `Core.lua` = log, `Window.lua` = `/mgapvp` window (All / Killed me / I killed / Tracked, newest first, Clear log asks twice in the window), `MGAPvPLog.lua` = events + hub entry + one-line death chat ("Killed by X (Race Class level) with Spell in Zone", "Probably killed by X ..." for a guess). **It never touches the combat log**: Forever marks `COMBAT_LOG_EVENT_UNFILTERED` `HasRestrictions` and `CombatLogGetCurrentEventInfo` `SecureOnly` (`C_CombatLog` / `C_CombatLogSecure` docs, build 1.60.1.71037); registering it is blocked as taint (`taint.log`: "blocked because of taint from MGAPvPLog - MGAPvPLogEvents:RegisterEvent()"), which showed the "blocked from an action only available to the Blizzard UI" pop-up and left the log empty. `wowPvPLogAddon.test.ts` fails on any COMBAT_LOG / CombatLog token in the addon's code. Never re-add it. What it uses instead: sightings (`M.Sight`: target, mouseover, nameplates; hostile players only, every value through `open()` so a secret one (`issecretvalue`) is skipped), a fight = a sighted hostile player in combat while you are, who is your target or targeting you; the killer = the death recap (`C_DeathRecap.GetRecapEvents()[1].sourceName`, matched by name to a player you sighted, spaces and hyphens alike: seen in game 2026-11-30, the recap IS readable for a player killer and says "First Surname" where `UnitName` gives the two separately (stored "First-Surname"); the recap can arrive after `PLAYER_DEAD`, so `ResolveDeath` is retried each second for `RECAP_WAIT` 3 s, and a recap identical to the last death's is ignored as stale); with no readable recap the hostile player who was fighting you last (else seen last) within `KILL_WINDOW` 10 s is named "probably" (`entry.probable`, never auto-tracked); a recap naming something nobody saw (a creature, the environment) blames no player; a death that gets no name still prints why, and the last 20 deaths are saved in `MGAPvPLogDB.deaths` (`recap` state, `source`, `killer`), so read that first if a killer is missing; no event fires while a fight just goes on, so `M.WatchFights` re-reads the target and nameplates every second (sighting only players fighting you); your `PARTY_KILL` (attacker must be you and readable) on a sighted hostile player = "I killed"; a fight idle 60 s = "Fought". Keeps the last 200 entries; an enemy with no entry left is forgotten with its totals; level/guild/race/class only from what the game showed, never invented. Download card `PvPLogAddonCard` on the Macros page. Tests: `wowPvPLogAddon.test.ts` on `wowPvPLogStubs.lua.ts`. Tracking (`Track.lua`, `MGAPvPLogDB.tracked`, keyed by lowercase name): a kill-on-sight list. Whoever kills you (not a guess) is added (setting `autoTrack`, default on), a Track/Untrack button on every row and `/mgapvp track|untrack <name>` do it by hand. A sighting = `NAME_PLATE_UNIT_ADDED`, target, mouseover, or a groupmate's target (scanned every 5 s); it warns once per 60 s, again at once when they left for 20 s and returned (chat line always; sound + banner unless `alertFx` is off) and stores where YOU were (zone, subzone, `C_Map` position), never their position, the client has none. The Tracked tab shows it, and "Go to last seen" calls the public `MGAWaypoints.SetTarget({name, kind, map, x, y, zone})` (hidden without MGA Waypoints or a map position). Client assumptions never run in game: the death recap event fields (`sourceName`, `spellName`, `event`, `hideCaster`), whether the recap is filled in time and for a player killer, `GetPlayerInfoByGUID`, `PARTY_KILL` firing for a PvP kill, whether hostile-player units are readable at all in a PvP match (`UnitTokenPvPRestrictedForAddOns`), `C_Map.GetPlayerMapPosition`, `PlaySound` id 8959 / `SOUNDKIT.RAID_WARNING`, `party/raidNtarget` unit tokens.
- MGA Prices addon (`frontend/addon/MGAPrices/`, Interface 16001; inside the
  frontend so the caddy image's build context has it): item tooltips show the
  player's faction house price (×stack on a bag stack, plus what the whole stack
  nets after the house's cut; the stack size comes from Baganator's `BGR.itemCount`, a
  plain `count`, or the default bag slot's `C_Container` info, cheapest · on sale),
  every house while Shift is held; soulbound items with no price stay quiet;
  on your-house view a verdict line: "Sell on AH +X over vendor" when the
  market value after the house's cut (`cut` per house in `Data.lua`, from
  `AUCTION_CUT`) beats the client's vendor price (`GetItemInfo` 11th return)
  by >10% (`AH_BEATS_VENDOR_BY`, covers deposit risk), else "Vendor it"; "vendors
  won't buy it" at vendor price 0; no line while the client hasn't cached it;
  warns once prices are a day old; `/mgaprices` prints what's loaded. Addons
  can't go online, so the Auction house page's folded "Get these prices in your
  game tooltips" card (`PricesAddonCard`, `hooks/useDownloadPricesAddon.ts`)
  fetches all three houses and zips the addon (fflate, `lib/auctionHouse/pricesAddonZip.ts`)
  with a generated `Data.lua` (`lib/auctionHouse/addonPriceLua.ts`:
  `items[id] = {market, cheapest, on sale}`); the repo's `Data.lua` is an empty
  stand-in. Crafting demand on materials (`lib/auctionHouse/reagentDemand.ts`,
  thresholds in `data/auctionHouse/reagentDemandRules.ts`; the download loads
  every profession via `loadAllCraftingData`): `reagents[id]` = `{vendor = true}`
  (tooltip just says "sold by vendors" — crafting can't push those) or the
  leveling routes that use it (route recipes' reagents plus one level down
  through the profession's own makers/smelts, each profession's full span,
  2 named then "+N more") with a recipe count fallback; per house
  `crafts[id] = {recipe, profit}` = the best craft that pays after the house's
  cut (5%, Blackwater 15%), only for widely known recipes (no rare-drop
  patterns), made items with ≥5 auctions, profit ≥1s and ≥10% of the materials.
  Per house `wanted[id] = {recipe, count, sells}` (`mostWantedFor`) = the most
  valuable product the material goes into there (rare patterns included, not
  enchants, ≥5 auctions, selling for more than the material it uses — so
  Essence of Air → Fire doesn't count): the tooltip's "Wanted for | Runecloth
  Bag x5 · sells 7g 24s" says why a dear material's price is held up even when
  no craft pays; hidden when it's the same recipe as "Crafting pays".
  No price history exists, so the tooltip never claims a price WILL rise.
  Chat (`MGAPrices.lua`): a `ChatFrame_AddMessageEventFilter` on chat/loot
  events writes your house's market value after each item link (display only;
  `/mgaprices chat` toggles, saved in `MGAPricesSettings` via the .toc's
  SavedVariables); hovering an item link in a chat frame (incl. whisper windows,
  `FCF_OpenTemporaryWindow`) shows GameTooltip. Item tooltips are priced from
  all three client paths (TooltipDataProcessor, OnTooltipSetItem,
  `hooksecurefunc(SetHyperlink)`), deduped per item — a clicked link always
  gets priced. A clicked BoP link with no price says "can't be sold"; hovered
  soulbound items stay quiet. `src/__tests__/wowPricesAddon.test.ts` runs the real Lua under
  fengari against WoW stubs (`src/test/addonLua/`; they mirror the Forever
  client, which has only `C_Item.GetItemInfo`, no global `GetItemInfo`).
  Refresh = download again, or the PC updater (`frontend/updater/`, see its
  README): `npm run build:prices-updater` bundles `refreshPricesAddon` (same
  `addonPriceLua` + bundled recipe data) into one Node file that an hourly
  scheduled task runs to rewrite only `Data.lua`; tested in
  `updater/__tests__/refreshPricesAddon.test.ts`.
- MGA Loot addon (`frontend/addon/MGALoot/`, Interface 16001): on
  `START_LOOT_ROLL` it writes a verdict beside the roll window (chat when no
  `GroupLootFrameN` / `GroupLootContainer.rollFrames` frame has the rollID):
  "Upgrade +X% over [item]" / "Downgrade" / "About the same" (within 5%,
  `SIDEGRADE_PCT`) / "your slot is empty" / "Can't use: ..." (armor type,
  Plate/Mail before 40, weapon proficiency, shields, relics, off-hand without
  dual wield; since 1.15.0 also a tooltip "Classes:" list without yours, and any "Requires ..." line but a level
  that the client paints red, read down to the set name) plus tags (bind type, needs level, how effects and odd stats were counted).
  Since 1.6.0 there is no "Can't judge": every verdict is Upgrade / Downgrade / About the same.
  Since 1.7.0 the verdict says its weights and models are PvE (since 1.9.0 the "Scored for ..." line), and an entry
  with `pvp: true` (control, immunities / CC resists and breaks — auras 77/117/232, damage shields,
  procs when you're hit — `PROC_WHEN_HIT_BITS`, armor and resistance cuts) gets "(worth more in
  PvP)" on its note. A label only: never invent PvP weights. No Forever item carries resilience (stat
  35) or PvP power (57); Forever's own stat ids (83+) are unmapped and unidentified (2026-11-21).
  Since 1.8.0 a change to class spells (auras 107/108, `wow_loot/class_mods.py` + `class_spell.py`) carries
  `class` (the family's class, `SpellClassOptions` from wago hotfixes, owner from `SkillLineAbility.ClassMask`):
  any other class counts it 0 and it never triggers their item-level estimate. Valued only for damage / periodic /
  all-effects, mana cost and cooldown changes on a top-rank-by-60 spell with a cooldown; at the one spell it adds
  most to, never the sum. Crit, duration, range and the rest stay unresolved for that class.
  Since 1.9.0 plain stat lines GetItemStats doesn't return (Gemburst Circlet's "healing done by up to 13 and damage
  done by up to 4") are read from the tooltip (`TEXT_STATS` / `SCHOOL_TEXT` in MGALoot.lua) and scored exactly; a
  weight key GetItemStats or the effect data already counted is never added again. The tags became grey lines, one
  plain fact each (`greyLines`, at most `MAX_GREY_LINES` 3, biggest value first, then "+N more with /mgaloot check",
  which prints every line): "Scored for <spec> (raid stat values, PvE)" / "Scored with leveling stat values (PvE)",
  effect notes meaning first ("+2.3 DPS from this item's proc: ..."), "This item's <effect> is a guess: about N
  stats' worth, judging by item level" (never "~0": "adds little"), then binding / level needed. Never "·"-join them.
  Never rolls. Scores `GetItemStats` with Item compare's weights: `Data.lua` is
  generated by `lib/lootAddon/lootAddonDataLua.ts` (leveling weights below 60,
  Pawn Classic per spec at 60, class proficiencies, talent tab per spec in
  `data/lootAddon/lootAddonTalentTabs.ts`) and kept in step by a
  `toMatchFileSnapshot` in `src/__tests__/wowLootAddon.test.ts` (`-u` rewrites
  it). Rings compare with the weaker equipped one (since 1.2.0 a second line gives
  the % vs the stronger one, `(your other one)`), a two-hander with main + off
  hand, a one-hander with the off hand only when you dual wield a weapon
  there; armor never compares with a two-hander; "already wear it" only
  blocks Unique items. Since 1.14.0 an off-hand weapon never compares with a shield, nor a two-hander when the
  spec is a tank's (`tank = true` in Data.lua): "Can't compare: you use a shield". Since 1.4.0 Use / Chance on hit / Equip effects are scored from
  `MGALootEffects` (Data.lua, from `data/lootAddon/itemEffects.json`, **GENERATED** by
  `python -m scripts.wow_loot.item_effects [--hotfix-cache PATH] [--creature-cache PATH]`: client ItemEffect +
  Spell* tables with hotfixes, cmangos `item_template.spellppmRate` / `spell_proc_event`
  only when the client gives no proc rate, cmangos `creature_template` + `creature` for
  summoned creatures' DPS and the normal mobs you fight (`wow_loot/mobs.py`: medians by
  ten-level band; a summon Classic lacks is named from the client creature cache and counts
  at the median mob DPS of the item's level band); conversions in `wow_loot/effect_values.py`'s
  docstring). Each entry is a weight key (`dps` = weapon-DPS weight by slot, `use_dps` = a
  Use's damage, max of weapon DPS and spell damage × 3.5, `spell_dps` = damage from procs on
  your spell casts, spell damage weight × 3.5 so casters' 0 melee weight doesn't zero it,
  `dps_pct` = share of weapon DPS, `armor_cut` = average armor off the target, turned at run
  time into a share of weapon DPS by Classic's armor formula against `MGALootMobArmor` at your
  level, `ranged_*` = only for ranged-first weights, `none` = no combat value (control effects,
  resistance cuts no median mob resists), `unresolved` = the data can't value it) plus a note
  shown in the tags. An item with data and no `unresolved` entry has its effect lines covered.
  An `unresolved` item also gets a `budget` entry (`wow_loot/budget.py`): the stat points it lacks
  next to no-effect items of its slot group, quality and item level (median of cmangos-spell-free
  Forever items, `MIN_SAMPLE` 5 a cell: thin cells widen the ilvl window with neighbours scaled by
  `RandPropPoints`; a group short of items borrows its RandPropPoints column, legendaries borrow
  epics). The table itself is `MGALootBudget[group][quality][ilvl]` in Data.lua, so an item with an
  effect line and no data is estimated in game from `GetItemInfo` quality / ilvl / equipLoc and its
  `GetItemStats` points (DPS, armor, mana, health left out). A stat point is worth the mean of your
  positive weights over the five primary stats; the estimate tops up what the item's valued effects
  already add (effect worth = max(valued, points x average weight)). A stat with no weight counts at
  the average weight; resistance, mana and health count as 0. ProcChance 101 means "not set" and is never a number, and
  neither is 100 on a proc whose tooltip says "chance" (Forever's "Chance on harmful spell cast"
  auras): those count only at a long internal cooldown (≥ 10 hits/casts), the most they can
  proc, and the entry says so (`ceiling: true`). Since 1.12.0 the addon scores both sides with and without
  ceiling values; when the verdicts differ it reads "Depends on the proc on <item>" with both percentages
  (kind `depends`, never a bag upgrade). A missing rate is unresolved, never guessed. Trinkets are scored like
  rings. Spec at 60 = `/mgaloot spec <id>` (saved in `MGALootSettings`) else the talent tree with the most points:
  Forever is client game type `camelot`, whose UI source doesn't load the `GetTalentTabInfo` wrapper, so
  `pointsByTree` reads `C_Traits` the way Blizzard's Forever talent window does (`GetGroupDisplayInfoByTreeID`
  sorted by `orderIndex` + `GetGroupCurrencyInfo(...).currencyInfos[1].spent`, config from
  `C_SpecializationInfo.GetCombatConfigIDForSpecGroup`), with `GetTalentTabInfo` as the fallback. `/mgaloot` prints
  the points it read.
  Hit and crit are ratings on Forever (stats 31 / 32). The tooltip's percent (decimals, "1.0%") wins; with none,
  `MGALootRatingPerPct` in Data.lua converts, generated from `data/combatRatings.ts` (the client's
  `combatratings.txt`: hit 10, crit 14, dodge 12, parry 15, block 5 = 1%), the same table every gear score on the
  site uses (`scoring/ratings.ts`). Plain hit / crit take the larger of the plain and spell weight
  (Forever's character sheet shows one crit, the max of spell / ranged / melee).
  `/mgaloot check <link>` judges any item. Since 1.1.0 the same verdict (`judge(link, true)`:
  no bind/level tags, the tooltip has them) is added to every GameTooltip /
  ItemRefTooltip item via the MGA Prices hook trio (TooltipDataProcessor
  post-call, OnTooltipSetItem, SetHyperlink), once per show (`mgaLootItem`
  item-id guard, reset on OnTooltipCleared — the hooks see a full link OR the
  raw `item:` string, so never guard on link text; left unset while the item is
  still loading), using `GetItem()`'s full link; nothing on an item you wear
  (compared by `itemString`). `/mgaloot tooltip on|off` (saved). `/mgaloot bags` lists
  bag 0..`NUM_BAG_SLOTS` upgrades biggest first (empty slot on top, "needs
  level N" noted; `C_Container` else the old globals). Every client API is feature-checked
  (Forever's are undocumented). Download = the folded card on Item compare
  (`components/compare/LootAddonCard.tsx`, zip via the shared
  `lib/addons/zipAddonFolder.ts`). Tests run the real Lua under fengari
  (`src/test/addonLua/wowLootStubs.lua.ts`).
- MGA Dungeon Quests addon (`frontend/addon/MGADungeonQuests/`, Interface 16001):
  - Tier 0 (`TierZero.lua`, since 2.8.0; loads after the main file and `Owned.lua`): loot rows tag set pieces
    (yours: need / have / upgraded, listed first on each boss; others: "Tier 0 (Mage)"), a boss button names the
    slots you still need, and "Your Tier 0" (button, MGA menu, `/mgadq t0`) is the eight-piece checklist by dungeon.
    Where a piece drops comes from the journal's boss loot (`M.DungeonSources` / `M.DungeonBlocks` in the main
    file, shared with BiS); pieces no boss lists get their own block, so the page never reads as if the boss drops
    were the whole set. A Dungeon Set 2 piece counts for its slot. Sets come from
    `data/dungeonQuestsAddon/tierZeroSets.json`, generated by `python -m scripts.wow_dungeons.tier_zero` (client
    `ItemSet`; the class per set is the script's table, since the pieces have no class restriction in the client).
  - `Owned.lua` (2.11.0): where you have an item (worn, bags, bank) for Tier 0 and BiS. Bank contents are
    remembered per character from the last bank visit (`MGADungeonQuestsCharacter.bank`; 2.8's `tierZeroBank`
    is carried over).
  - Your BiS (`Bis.lua`, 2.11.0): the player's own Best gear → My lists, never a list we curate. They live only in
    the browser, so the download is built there: the card (`DungeonQuestsAddonCard` + `DungeonQuestsBisPicker`,
    `hooks/useDownloadDungeonQuestsAddon.ts`) ticks lists (default: what this browser packed last, else Pre-raid +
    Raid, else every list with items), loads each item's page for where to get it per faction
    (`api-client lib/dungeonQuestsAddon/loadBisAddonLists.ts`, `itemPlace` at max level; no page → reputation
    standing, "hasn't appeared in the game files" or "no such item") and writes `BisLists.lua`
    (`bisListsLua.ts`; the repo's copy is the no-lists file and a test keeps them equal). The packed snapshot
    (`mga.wowForever.dungeonQuestsAddon.packedBisLists.v1`, list id → `updatedAt`) drives the "changed since you
    downloaded" note. In game only your class's lists count: loot rows say "Your BiS / pre-raid BiS / leveling
    list: need / have / replaced" (replaced = a later phase of the same spec has every item of that slot group,
    rings / trinkets / weapons together, in your hands; a Tier 0 piece upgraded to 0.5 counts as had; the BiS tag wins over Tier 0), the boss button merges
    BiS and Tier 0 slots, and "Your BiS" (button, MGA menu, `/mgadq bis`) lists what to get by dungeon, what no
    boss drops with its item-page source, what you have and what's replaced, with the packed date.
    `scripts/agent/install-wow-addons.sh` keeps an installed `BisLists.lua`.
  the dungeon page's "Before you go" in game, in a window laid out like Blizzard's Dungeon
  Journal (Forever's client doesn't load the real one): a grid of every dungeon, then bosses
  on the left page and Quests / Overview / Loot tabs on the right. Its art is the client's own
  journal textures BY FILE ID (`data/dungeonQuestsAddon/journalArt.json`, each id checked present
  in the wowf build on wago.tools; a dungeon or boss without art gets the journal's default).
  Journal text (lore, abilities) isn't available for Forever, so the pages show MGA's own data;
  drop chances are Classic's and say so. `Data.lua` = per dungeon its bosses + loot and, per faction
  (`alliance` / `horde`, `UnitFactionGroup` lowercased) the same `questLines()`
  the page builds, generated by `lib/dungeonQuestsAddon/dungeonQuestsAddonDataLua.ts`
  and kept in step by a `toMatchFileSnapshot` in `src/__tests__/wowDungeonQuestsAddon.test.ts`
  (`-u` rewrites it, so re-run it after any dungeon-quest data change). `/mgadq` opens
  the dungeon you're in (`GetInstanceInfo` 8th return = `instanceId`), else the grid of
  dungeons with how many quests for your faction + class are left to pick up;
  a line whose quests need a profession (`dungeonQuests.json` `skill` = [SkillLine id, skill]
  from cmangos `RequiredSkill`/`RequiredSkillValue`; the line takes the hardest need of its
  quests, `strictestSkill` in `lib/dungeons/questSkill.ts`) is hidden in game when the Skills
  tab (`GetSkillLineInfo`, enUS names) lacks that profession, and says "Needs Leatherworking
  225 (you have 200)" when it's too low; on the page it's a "Needs …" chip, never hidden
  (Pratt McGrubben's Wild Leather quests need Leatherworking 225 — operator report 2026-11-16);
  `/mgadq <name>` opens one. Steps tick from `C_QuestLog.IsQuestFlaggedCompleted`
  (falls back to the global `IsQuestFlaggedCompleted`), with the site's implied-steps rule
  (a done step ticks the steps before it, never another dungeon quest) plus one the site
  can't see: a quest in your log ticks the steps before it. Entering a dungeon prints a chat
  reminder of quests not picked up (`/mgadq remind off`, saved in `MGADungeonQuestsSettings`).
  Each line's "Next:" (`M.NextText`) says get it (giver, where, level), finish it (objectives)
  or turn it in (to whom); every step's objectives + `turnIn` come from the quest pages' data
  (`loadDungeonQuestsAddonDetails` -> `lib/quests/loadQuestDetail.ts`, shared with the quest page).
  A Route button plans the way to the line's next stop (the giver, who takes a finished quest back
  when `turnInMap` is known, or a dungeon quest's door; the Overview tab routes to the door): the
  World Map directions' travel-time search in Lua over `MGADungeonQuestsTravel` (`travelDataLua.ts`,
  from `worldMap/travel.json`), same speeds, straight lines because the addon has no walk graph.
  Each leg sets a World Map waypoint (`C_Map.SetUserWaypoint` + `C_SuperTrack`, feature-checked) and a
  movable tracker advances on arrival. Known flight paths come from `C_TaxiMap.GetAllTaxiNodes` on
  `TAXIMAP_OPENED`, saved per character in `MGADungeonQuestsCharacter`; a continent with no flight master
  opened yet counts them all and says so. Inside an instance (`UnitPosition` is nil) it falls back to a pin.
  Turn-ins: every finished quest in the log (any quest) gets a World Map pin at whoever takes it back, one
  pin per NPC (frames on `WorldMapFrame:GetCanvas()`, redrawn on `OnShow`/`OnMapChanged` and quest events;
  zone map = that zone, continent maps via `C_Map.GetMapPosFromWorldPos`). `/mgadq turnin` or the map's
  "Route turn-ins" button orders the stops (travel-time matrix from the same search, nearest stop then 2-opt)
  and routes stop by stop, moving on when the stop's quests leave the log. Spots come from `TurnIns.lua`
  (`turnInsDataLua.ts` <- `loadTurnInSpots.ts`: a quest's single ender placed where that NPC id gives a
  quest in any quest shard; ~3,000 of ~3,500 quests). `/mgadq pins off` hides the pins.
  Writ spots (2.3.0): where a Craftsman's Writ is delivered is in no game data (not Blizzard's API, the
  client DB2s or the quest cache), only on the map while you hold it. On quest events the addon reads each
  writ quest's marker (`C_QuestLog.GetNextWaypoint`, else `C_QuestLog.GetQuestsOnMap` over Azeroth's zones)
  into account-wide `MGADungeonQuestsSettings.writSpots[questId]` = `{zone, map, x, y, seen, faction}`;
  `/mgadq writs` shows the count and the writs not yet marked. The Crafting writs page
  (`/wow-forever/writs`) reads `data/professions/writs/writs.json` from
  `python -m scripts.wow_writs.build`: writs = `item_names.json` "Craftsman's Writ: X" items; tier
  (`name_description`) and quest from Blizzard's item API; the item asked for matched by craft name in
  `professions/crafting/*.json` (recipe, made item, or teaching item minus "Recipe: " etc.; no single
  match = null, shown "Unknown item", never guessed); turn-in spots merged from every
  `WTF/Account/*/SavedVariables/MGADungeonQuests.lua` (`MGA_WOW_WTF_DIR` overrides) over the ones already in
  the file, so a run never loses one. Rerun the build after the operator has picked up writs.
  Download card = `components/dungeons/DungeonQuestsAddonCard.tsx` on `/wow-forever/dungeons`
  (`?addon=open` opens it; "Before you go" links there via `DUNGEON_QUESTS_ADDON_PATH`).
  Lua tests run under fengari with `src/test/addonLua/wowDungeonQuestStubs.lua.ts`.
- Waylaid crates page (`/wow-forever/crates`) reads `data/professions/crates/crates.json` from
  `python -m scripts.wow_crates.build`: crates = `item_names.json` "Waylaid Crate: X" items (the unlabelled
  "Waylaid Crate" is opened, not filled); tier = the tier word in the name ("Earthly Expert Herbs" is Expert);
  bundles parsed from the item's "Use: Fill the crate with any bundle from the following list:" text in
  Blizzard's item API (one material per line, "- 10 Stranglekelp"); materials matched by exact item name,
  a name on several ids narrowed with `BlizzardStatic.item_known` (Forever's API 404s removed ids, e.g.
  Dark Iron Ore 11099 vs 11370); anything unreadable stops the build. The page prices every bundle
  (count × market value) and the crate itself from the AH; cheapest priced bundle + crate = total.
  Each crate carries Blizzard's item quality (`common` | `uncommon`; Fabrics/Ingots/Parts are uncommon) and
  the name is coloured by it. Rewards come from `data/professions/crates/crateRewards.ts` (tier × quality:
  Apprentice 5/10, Journeyman 10/20, Expert 15/30, Artisan 20/40); cost per reward = total ÷ rewards, to the
  nearest copper. The default sort is `perReward` ascending, unknowns last (`?sort=total` still works).
- Material prices fill in automatically (`CraftPriceField` shows the price as
  its value, labelled "Auction house"). An item with no auction price is
  worked out in `crafting/derivedPrices.ts` — an essence from the other half of
  its pair, or an item another profession makes from its reagents (`makers` in
  the generated crafting JSON, `maker_records` in `build.py`), only when every
  reagent has a price. Precedence: yours > auction > worked out. Still nothing
  = "Not on the auction house yet", never a request to type one. Route lines
  show each material's unit price from the same price book as the totals.
- Typed prices are optional overrides (`mga.wowForever.professions.priceOverrides.v2`,
  priced professions only); the pre-auction key `...prices.v1` is removed on read.
- Tests stub the hook with `src/test/auctionPricesStub.ts`; E2E stubs
  `/wow/prices` (not `/wow/prices/refresh`) per house (`e2e/mocked/wow-forever-auction-prices.spec.ts`;
  specs that only need "no prices yet" use `e2e/mocked/fixtures/emptyPrices.ts`).
  `e2e/wow-forever-prices-api.spec.ts` checks the live endpoint.

#### Feature requests (anonymous; Claude-refined; operator-only triage)

- Visitors submit a request in their own words; Claude (Haiku,
  `CLAUDE_FEATURE_REFINER_MODEL`, one forced `record_feature_request` tool call)
  returns `new` (a PRIVATE `submitted` story), `duplicate` (linked to an existing
  public story + the submitter's vote), `needs_clarification` (one question; the
  follow-up — answered OR an empty "Skip, submit as is" — is always refined,
  never asked again) or `rejected` (private reason). Backend:
  `app/api/wow_features.py` (public), `app/api/wow_feature_triage.py` (triage),
  `app/services/wow/feature_requests/`, models `wow_feature_story` /
  `wow_feature_submission` / `wow_feature_vote` (migration 0049).
- `POST /api/wow/feature-requests` gating order: availability (503
  `feature_requests_unavailable` — same rule as the item reader, cap
  `WOW_FEATURE_REQUEST_DAILY_CAP`) → per-IP 5/h + 20/day → Turnstile →
  validation → inbox guard (503 `feature_inbox_full` at 500 untriaged) → same-text
  reuse (no Claude call) → durable daily cap on its own bucket → Claude (no DB
  transaction held) → write transaction (target re-read `FOR UPDATE`, follows
  `merged_into` once). Claude's output is untrusted: enums enforced,
  `duplicate_of` must be a short id that was in THIS prompt (≤200 public
  candidates), length caps, links / markup / `@names` dropped
  (`feature_response_mapper`).
- Public responses never carry `raw_text`, `priority`, `ip_hash`, `voter_key`
  or submissions (`tests/test_wow_feature_requests_api.py` checks every key).
  Votes: no Turnstile (they work in the Discord Activity), 60/h per IP, one per
  browser (`voter_key` = HMAC of the localStorage client id) and ≤3 per network
  (IPv4 / IPv6 /64) per story.
- Triage: `/api/wow/feature-requests/triage/*`, mounted in BOTH modes, gated
  at router level by `current_superuser` — the operator's normal sign-in
  (JWT Bearer; TOTP at login if enrolled). No session → 401, a non-superuser →
  403. `Cache-Control: no-store` on every triage response; the audit actor is
  the operator's user id (`changed_by` from the JWT). PATCH and merge require
  `If-Match` = the story's `updated_at` (428 / 400 / 412 `story_changed`).
  Runbook: `docs/wow-forever-feature-triage.md`.
- Triage screen `/wow-forever/triage` (frontend, own lazy chunk, noindex,
  unlinked): `pages/WowTriagePage.tsx` + `components|lib|hooks|data|types/
  featureRequests/triage/`. Endpoints are injected into the app's `baseApi`
  (`api/triageApi.ts`, `keepUnusedDataFor: 0`; Sign out resets `baseApi`, so
  no private row survives it); every call goes through `triageRequest.ts`
  (shared axios + Bearer, fetch adapter: no-store, no referrer, keepalive
  writes). Signed out → `/login` with `state.from` = the triage URL
  (`TriageAuthGate`); a 401 mid-session clears the session (shared
  interceptor) and does the same; a 403 says the account isn't the operator.
  Every Sign out (screen, shell) goes through `signOutAfterSaving`
  (`lib/auth.ts` + `lib/pendingWrites.ts`), which sends writes still in their
  undo window before the token is cleared. Refuses to run framed / in the
  Discord Activity. Player text is rendered as text nodes in
  `TriageSubmissionQuote` with hidden characters revealed
  (`revealHiddenChars.ts`). Approve / Not planned / Hide are delayed with Undo
  (`useDelayedAction`, flushed on pagehide); Merge confirms and is immediate.
  Tests: `src/__tests__/wowTriage*.test.ts(x)`, `e2e/mocked/wow-forever-triage.spec.ts`,
  `e2e/mocked-serve-only/serve-only-operator.spec.ts`.
- Retention: scheduler job `purge_wow_feature_submissions` (daily) and
  `python -m app.cli purge-wow-feature-submissions`.

#### "Ask" chat relay (`POST /api/wow/chat/turn`)

- A stateless relay: the browser sends the whole conversation, the server adds
  its own system prompt, tools, model and `max_tokens`
  (`app/services/wow/chat/chat_tool_schema.py`, prompt-cached) and returns
  Claude's next message + a signed ticket. The BROWSER runs the tool calls
  (`search_npcs`, `find_places`, `search_items`, `dungeon_info`,
  `get_player_context`, `find_rares`, `profession_guide`, `gold_farming`,
  `find_macros`) against its bundled data — and `auction_prices` /
  `server_status` against the site's own `/api/wow/prices` and
  `/api/wow/server-status` — and sends the results back. Tool
  definitions go out on every turn: `test_wow_chat_schemas.py` caps their size
  and checks the profession / class / sort / region enums against
  `wow_chat_enums.py`, `SERVER_STATUS_REGIONS`, `PRICE_FACTIONS` and
  `PRICE_SERVERS` (`auction_prices` takes an optional `faction` and
  `server`, default `pvp`; no region: prices are US only).
  Nothing is stored; logs carry codes and counts, never message text.
- Gating order: `BodySizeCapMiddleware` (413 `chat_body_too_large` > 64 KB,
  before parsing) → availability (503 `chat_unavailable`, same rule as the item
  reader, both token caps) → continuation: ticket signature / expiry / network
  / rounds left, then per-IP 60/h; new message: per-IP 20/h + 60/day, then
  Turnstile (action `wow-chat`) → strict transcript rules
  (`chat_transcript.validate_turn`, `extra="forbid"`, text / tool_use /
  tool_result blocks only) → ticket digest = the history this server answered
  → durable token budgets (global `wow-chat` + per network
  `wow-chat-ip:<hmac>`, reserved before the call, settled from Anthropic's
  usage, released on failure) → Claude → reply filtered to known tools.
- Ticket: `base64url(payload).base64url(HMAC)`, key HKDF'd from
  `SECRET_KEY`; payload = network hash (IPv4 or IPv6 /64), expiry (15 min),
  tool rounds left (3; the last round runs with `tool_choice: none`) and the
  conversation digest. Limits and error codes: `app/core/wow_chat_limits.py`.
  Tests: `tests/test_wow_chat_api.py`, `test_wow_chat_ticket.py`,
  `test_wow_chat_schemas.py`.

#### "Ask" chat page (`/wow-forever/ask`)

- `pages/WowAskPage.tsx` + `components|hooks|lib|data|types/ask/`. The hub's
  `HubAskBox` sends to `/wow-forever/ask?q=`; the page sends it once and drops
  `?q` (replace history). Offered only where the item reader is
  (`isHumanCheckedFeatureOffered`), browser-only inside the Discord Activity.
- **Tools run in the browser** (`lib/ask/runAskTool.ts` → `lib/ask/tools/`),
  reusing the site's own code — never a second search: `searchAllNpcs` +
  `viewMapSearch` (nearest, `usableBy` faction), `findPlaces` / `bestPlaces`,
  `searchItems`, `loadDungeons`; the guide tools reuse the pages' own logic:
  `fitsLevel` + `rankRares` (the zone's rares, then its continent's),
  `resolveRoute` / the hand-written routes (`loadProfessionRoute`,
  `professionRouteRows` — crafts and materials from the player's skill),
  `farmsFor` + `tipsForLevel` (gold an hour is VENDOR prices), `searchMacros`
  over `ALL_MACROS` (the card shows the macro text; Claude only gets titles).
  Rares, gold farms and crafting data load on first use. The live tools call
  the pages' own RTK Query endpoints outside React (`lib/ask/askLiveData.ts`,
  same cache): `auction_prices` (US only; the PvP server's house for the
  player's faction unless Claude passes `faction` / `server`) = `mapPriceList` + the Auction house
  search, exact name first (`askPriceMatches`), whose house it is, market
  value and cheapest only as formatted, units on sale, how old the prices are
  and a "more than 12 hours old" note (`pricesAreOld`, `PRICE_STALE_HOURS`);
  no prices for that house, no match, or a failed load each come back as a
  note / error telling Claude not to guess.
  `server_status` (the saved region, `useWowRegion`, unless the player named one) lists each ruleset up / down + when it was checked; a
  failed check (502) is an error saying never to call the servers up or down. No level said or
  saved = a "level not set" result and no card. Input is checked against the schema
  (`validateAskToolInput`); results are capped under the relay's 4 KB. "From"
  comes from the place named in the question, else the saved World Map
  location (`resolveAskOrigin`); an unknown place is said so, never swapped.
  The World Map is `useWorldMap` (Classic + "Seen in game" captures), the
  same merged data the map page uses. `search_npcs` plans a route (the World
  Map's `planDirections`, walk graphs via `loadAskWalkGraphs`) to the
  `TRIP_CANDIDATES` straight-line nearest and orders by its travel seconds
  (`lib/ask/askTrip.ts`); each row's `distance` is "about N min, ~Y yd" and
  `route` the real steps ("walk → fly to X → boat to Y"), which is the only
  travel Claude may describe (SYSTEM_PROMPT). `rankPois` itself is plain
  nearest-yards (no capital bonus), so list order = shown distance.
- Turn loop `lib/ask/askTurnLoop.ts` (pure; question with the human check,
  tool results with the ticket); state `hooks/ask/useAskChat.ts`: a failed
  question rolls back and offers Try again (counting down Retry-After),
  daily cap = no button, expired chat = New chat (Undo for 10 s), Cancel puts
  the question back in the box. Finished questions persist in sessionStorage
  (`lib/ask/askStorage.ts`, re-validated on read). Turnstile action `wow-chat`,
  one token per question (`useAskTurnstile`).
- Mini-map pins (`lib/ask/askMapPins.ts`) reuse the World Map's
  `clusterMarkers`: results that overlap are one "×N" pin; the picked row is
  never grouped and is drawn red.
- Cards (`components/ask/cards/`): NPC results with a mini map and numbered
  rows; picking a row shows **Route there** =
  `/wow-forever/map?faction=<A|H>&to=npc:<id>&dir=1`, plus `&from=pt:<zone>,x,y` ONLY when
  the start came from the player's message (`lib/ask/askLinks.ts`, the World
  Map's own `formatEndpoint`). `faction` is the faction the search planned its
  routes as (`AskNpcCard.faction`); the World Map honours `?faction=` for that
  visit only (`hooks/useFactionOverride.ts`), never writing the saved faction,
  and picking a faction in the You section drops it. A picked row that shares
  its spot with a "×N" pin pushes that pin aside (`AskPin.nudged`). Places, items (`ItemNameLink`), dungeon, "Where
  are you?". Rares and gold farm spots share `AskSpotsPicker` (mini map,
  numbered rows, Route there = `to=pt:<zone>,x,y`, rares also "Show on the
  World Map" = `rareMapHref`); profession steps; macros reuse `MacroCard` (Copy
  button); prices (`PricesCard`, "Auction prices · PvP · Alliance AH": rows + the
  Blizzard credit via `PriceCreditLine`, shared with `PriceCredit`, with its
  old-price warning; "Open the Auction house" carries `?house=`; "Couldn't
  load" with no figures) and server status (`ServerStatusCard`: `SummaryLine` +
  `ServerRulesetList`, shared with the server status section; Blizzard
  unreachable is never "down"). Each guide card links to its page (`lib/ask/askGuideLinks.ts`) —
  offered, never followed for you. Every empty-state example is checked against
  real data in `wowAskTools.test.ts` / `wowAskGuideTools.test.ts` (no live-data
  examples: they'd depend on today's prices). Live tools: `wowAskLiveTools.test.tsx`. Tests:
  `src/__tests__/wowAsk*.test.ts(x)`,
  `e2e/mocked/wow-forever-ask.spec.ts` (relay mocked).

#### Food picker (`/wow-forever/food`, "What should I eat?")

- Level + class + spec + activity (Leveling / Dungeon / Raid / PvP / Fishing /
  Just healing) + optional Cooking skill → best pick, runners-up (same-effect
  foods folded into one row), "Worth training for" (better but above your
  skill) and "Next upgrade at level N". Settings live in the URL
  (`?lvl&class&spec&act&skill`, replace-history) and
  `mga.wowForever.food.settings.v1`; first visit seeds level/class from the
  World Map player settings.
- **Data is GENERATED** — `python -m scripts.wow_food.build` (from `backend/`)
  writes `data/food/foods.json` from the Forever client (SkillLine 185
  recipes → created item → its use spell → Food/Drink + Well Fed spell). Buffs
  are parsed from the client's evaluated tooltip text (`scripts/wow_food/tooltip.py`
  evaluates `$s/$o/$t/$d/$@spelldesc` tokens), never from aura codes.
  `data/food/classic/trainerSkills.json` (trainer recipe skill) is cmangos
  GPL data — keep its LICENSE + README. `tests/test_wow_food_generator.py`.
- Ranking (`food/`, pure, unit-tested): leveling uses the class leveling rule
  of thumb; other activities use Pawn's Classic spec weights. Attack power
  counts once (max of melee/ranged), healing only for healers, a healer's
  `spell_power` never counts as spell damage, PvP lifts Stamina to your main
  stat's worth. Feasts only for Dungeon/Raid. The +5% kill-XP carries the
  Unconfirmed badge (conditions unpublished).
- **Food detail** (`/wow-forever/food/:foodId`, `pages/WowFoodDetailPage.tsx`):
  every food name in the picker links here, carrying the picker query so Back
  returns to the same answer. Shows what it does, how to learn it (skill
  learn/green/grey; vendors, quests, drops, containers), each ingredient's
  sources, and what to cook it at (`focus`: Cooking Fire / Forever's Iron Oven).
  Vendors: player faction (World Map settings) + neutral first, other faction
  behind a toggle; Directions go to `/wow-forever/map?to=pt:<zone>,<x>,<y>&dir=1`
  (vendors aren't World Map POIs, so `npc:` doesn't resolve). Each farmable
  mob carries a spot — its densest pack (spawns within 150 yd) in the zone it's
  most common in — with the same Directions link. Reagents you can
  buy, fish or open from a container hide their mob-drop list.
  Sources are `data/food/classic/recipeSources.json` — cmangos Classic data
  from `scripts/wow_food/recipe_sources.py`, GPL, same LICENSE. Items with id
  ≥ 100000 are new in Forever and have no source data.

#### Advisor (`/wow-forever/advisor`, "What should I be doing?")

Ranked flags for the selected character: cooldown crafts, idle materials, quests for gear, gear and pre-raid gaps,
enchants, missing recipes, skills and reputation. On the web and on the phone (`mobile/src/features/wow/advisor/AdvisorScreen.tsx`).

- Checks are pure functions of one `AdvisorInput` (`api-client/src/wow/lib/advisor/*Flags.ts`, listed in `buildAdvice.ts`).
  A check that can't be made returns an `unknown` with its reason; it never guesses.
- Bags, bank and cooldown readings aren't in Blizzard's API. The player picks `Syndicator.lua` / `MGAProfessions.lua`;
  `lib/savedVariables` parses them in the browser (literals only, nothing runs) and they stay on the device.
  Test files are made up: never commit a real SavedVariables file or anything from one.
- Phone screen: `AdvisorScreen` reuses `useAdvisor`, `GearSettingsCard` and `useGearSettings`. Words shared with the website live in
  `ADVISOR_COPY` / `ADVISOR_UPLOAD_COPY` (`data/advisor/advisorCopy.ts`): the website imports them, so its text and markup stay as they were.
  A card shows its first 3 per group with "Show N more"; the stat difference is said in words ("better" / "worse"), and the item name
  opens the item sheet (the website's inline tooltip isn't on the phone). Upload card above the advice when no files are kept (position fixed
  at mount, so it doesn't jump when the files land), below it otherwise. While the files parse (the JS thread is blocked for seconds on a
  big one) the screen shows `AdvisorReading` first: `nextFrame()` lets that paint before the parse starts. A file that fails is named
  and the others are kept (`useImportAdvisorFiles`). `UploadProblem.nextStep` carries the "what to do in the game" line only the phone shows.
  The recipe-id map (`recipeSpells`) is loaded with `loadAdvisorData`, not imported by the checks, so the route file stays free of the
  big data (`wowAdvisorWithoutBigData.test.ts`). No endpoint here is rate-limited, so no hold is needed.
- Phone file picking (`mobile/src/features/wow/advisor/useImportAdvisorFiles.ts`,
  `utils/readPickedAdvisorFile.ts`). It picks with the shared `openDocumentPicker` (`expo-document-picker` is a native
  dependency of this app: a development build made before it was added must be rebuilt before a screen that imports it
  runs), checks the name (`.lua`), the picker's size and the copy's own size (`ADVISOR_FILE_MAX_BYTES`), reads the text
  with the async `file.text()` (off the JavaScript thread; the parse itself is not), then the shared `addUploadText`
  (refuses NUL bytes and U+FFFD, maps `LuaParseError` to an `UploadProblem` with the shared `ADVISOR_FILE_COPY` words;
  the website's `useReadBagFiles` uses it too, plus the size check before reading). Nothing is sent anywhere, and only
  what the Advisor reads is kept (never the text, a name or a path); `forget` (`useAdvisorUploads`) removes the stored key.
  A report carries one of `ADVISOR_FILE_ERROR_CODES` and nothing from a file; the shared `picked_file_cleanup_failed`
  report (a picked copy that wouldn't delete) carries the native error and a generated-UUID folder URI, no user data.
  Classification is by error type (`LuaParseError`), never by message. `parseSavedVariables` scans strings by hand
  (a regex over a long string overflows the stack) and shares `skipBlank` and `LuaParseError` with the World Map capture
  reader (`worldMap/capture/luaTable.ts`); the two keep separate value readers on purpose: that one is strict (single
  quotes, unknown escapes and newlines in text are errors, nil fields dropped, 1..n tables become arrays) and this one
  is lenient (every table keeps its keys as text), so one reader would change a caller's results. Tests use
  `api-client/src/testSupport/advisorFiles.ts` (made up).

#### World Map (`/wow-forever/map`)

- Frontend-only, static data under `api-client/src/wow/data/worldMap/`, logic
  in `api-client/src/wow/worldMap/` (pure, unit-tested), page in
  `pages/WowWorldMapPage.tsx`. Player choices (faction/class/zone/level/position)
  live in localStorage key `mga.wowForever.worldMap.player.v1` — preferences
  only, never world data.
- Phone: `mobile/src/features/wow/worldMap/` (route `map`, `WorldMapScreen`), "find a place and see it on the map". A where-you-are row (opens
  `WhereSheet`: the shared `useWhereEntry`, faction, class, level), Find (`searchMap`; what's typed replaces the tabs; "Show all" is
  `useMapSearch`), then a Map | List tab (`?view=`). The list (`mapListSections`) is the web page's nearest services, Find, quest givers and
  dungeons, each row with "Show on map". The map (`MapCanvas`) is one zoom/pan surface (gesture-handler + Reanimated, math in
  `utils/worldMapScreen.ts`; pan and pinch run on the UI thread, so `panBy`, `zoomAbout`, `clampView` and the shared `clampViewport` are worklets): the art from `${WEB_BASE_URL}/wow-maps/<id>.webp` (a skeleton while it loads, the 10% grid if it fails), react-native-svg pins clustered
  44 pt apart (`clusterMarkers`' scale argument), a tap picks the nearest pin within 22 pt (a cluster opens the map its pins share, `clusterFit`, as on the website), else opens the zone under it, else lets go (`utils/mapTapResult.ts`); layer pins show on continents too, as on the website; a long
  press offers "I'm here" (asking first off your own zone). The map is one accessible element with actions; the List tab is its alternative.
  Links: `?m=`, `?poi=`, `?npc=` (with `?m=`, the NPC's spawn on that zone: a quest giver's line links its own zone), `?to=` (shown once, a `pt:` spot drawn as its own pin; with `dir=1` it opens Directions instead, from `?from=` or Your location (with no saved spot, From is empty and it says "Enter a starting point"), and the link then neither picks its NPC nor opens its map; once any Directions has opened (a card's too) a link's map is never opened, so a place chosen inside Directions does not move the map, and a trip with no route to draw (no start, or nothing connects the ends) looks at its destination's map on Directions' Map tab; `__tests__/wowMapRouteLinks.test.tsx`), `?faction=`, all replaced in place.
  An `?npc=` NPC only the NPC index has shows "Finding…" until it loads (Retry if it fails; picking or opening a map
  yourself drops it). A pick is looked at once its card is measured, and the view is kept to what's above the card
  (`clampView`, `focusView`), so a place near the bottom isn't hidden under it. "Show all" and a pick put the keyboard away; the
  field keeps saying what's shown; the search runs on a deferred copy of the text ("Searching…" until it catches up). Back (GO_BACK/POP only; any
  other navigation leaves at once) clears the search, or the picked place's card while it shows, then leaves; Back to list lets go of the pick.
  The loading outline mirrors the tab the screen opens on (`mapOpenTab`). At large text sizes the map keeps a least height (`mapCanvasMinHeight`): the where row, Find and the tabs scroll above it, the card covers at most `MAP_CANVAS.cardMaxShare` of the map and never so much that the zoom column above it runs off the map (`mapCardMaxHeight`), and scrolls; what sits over the map is clipped to it; the map's title and the card's name take their own rows. Zone names and a pick's name scale with the phone's text size (up to 2x).
  Map art paths (`lib/worldMap/mapArtPath.ts`) and percent-to-art-pixel maths (`worldMap/artPixel.ts`) are shared with the website. Shared with the website: `WORLD_MAP_COPY`, `viewedMapId`, `panelMarkers`,
  `fitTarget`, `endpointFit`, `typedWhere`, `whereSentence`, `instanceLevelLine`, `useWhereEntry`, `npcMapHref`, `poiSideBadge`, `MAP_PAGE_SIZES`, `MAP_ZOOM_STEP`. The NPC index loads only
  when the search is first used (or a link names an NPC the services lack). Not on the phone yet: directions, marks and shared views (so the
  website's `#view=` links in Farm, Rares and quest pickups stay text: `isUnbuiltWowHref` turns any map link with `#view=` into text, which Part 2's marks lift), the herb/ore/rare layers, the level-fit tint, Forever notes.
  Tests: `wowMap.test.tsx`, `worldMapScreenMath.test.ts`, `mapTapResult.test.ts`, `wowMapWithoutBigData.test.ts`, `wowWorldMapShared.test.ts` (api-client).
- **Data is GENERATED — never hand-edit the JSON.** Re-run from `backend/`:
  `python -m scripts.wow_world_map.build [--no-art]`. Sources are pinned in
  `scripts/wow_world_map/sources.py` (wago.tools DB2 export of the Forever
  client for zones/flight paths/map art/factions; cmangos classic-db at a
  pinned commit for NPCs). `tests/test_wow_world_map_generator.py` checks the
  coordinate conversion against wiki NPC positions and the committed output.
- **Licensing:** `data/worldMap/classic/` is derived from cmangos classic-db,
  GPL-3.0 — keep its LICENSE + README (commit SHA) next to the data. No cmangos
  code is copied; no Questie/ForeverGuide/Wowhead data. Every Classic row
  carries a Classic data badge in the UI (`poiProvenance`).
- **Map art:** `frontend/public/wow-maps/<uiMapId>.webp` (WebP q70, 1002×668,
  fully explored) stitched from the Forever client's map tiles — © Blizzard
  Entertainment, shown for reference in a free fan tool. One image loads per
  viewed zone. See `public/wow-maps/README.md`.
- **Satellite view** (P4; `MapStyleToggle` "Map / Satellite", bottom-left of
  the map box, 44 px radio group): each zone's and city's ground from the
  Forever client's own top-down **minimap tiles** (continent WDT `MAID` chunk →
  512 px BLP tiles), stitched by `python -m scripts.wow_satellite.build` (from
  `backend/`; `grid.py` = ADT grid math, `wdt.py`, `render.py`) into ONE
  2004×1336 WebP per map cropped to exactly the drawn art's frame (the zone's
  UiMapAssignment rectangle) — so the viewer, markers, hit-testing and every
  overlay are unchanged; only the `<img>` under them swaps (`MapGround`).
  Per-zone, not per-continent: same bounds as the drawn art, one image per
  view. **Drawn-only:** the world, the continents, dungeon interiors and the
  underground capitals Ironforge / Undercity (`INDOOR_CITIES` — the minimap
  shows the mountain over them). The build writes
  `data/worldMap/satellite.json` (build + map ids, GENERATED); images live
  under the download cache and are NEVER committed —
  `python -m scripts.wow_satellite.publish --to r2` (needs `scripts/.env.r2`,
  skips existing keys, `--dry-run`) uploads them to `wow/{build}/satellite/`,
  served same-origin by `GET /api/wow/satellite/{build}/{uiMapId}.webp` (the
  icon route/service, kind `satellite`, strict regex allowlist; no CSP change).
  Both run in `wow_refresh`. The choice is `mga.wowForever.worldMap.style.v1`
  (`hooks/useMapStyle.ts`, default Map); a map with no satellite view hides
  the toggle and keeps the choice. The drawn art stays underneath while the
  satellite picture loads (spinner on the segment), then it fades in; a failed
  load falls back to the drawn map with "Try again". The viewer carries
  `data-map-style` and `group/viewer`, so `SATELLITE_*` classes
  (`data/worldMap/mapStyle.ts`) darken label / route halos and rim markers
  only on the satellite view. Tests: `tests/test_wow_satellite_generator.py`
  (grid math, crop, Farley's inn in its tile, idempotent publish),
  `wowWorldMapSatellite.test.tsx`, `e2e/mocked/wow-world-map-satellite.spec.ts`
  (set `MGA_SATELLITE_DIR` to the build folder for alignment screenshots).
- **Pan / zoom viewer** (`MapCanvas` → `hooks/useMapViewer.ts`): Leaflet 1.9
  (`CRS.Simple`), wrapped by our own hook — never react-leaflet (Hippocratic
  licence) and never Leaflet's controls. Leaflet is lazy-loaded
  (`web/leaflet/loadLeaflet.ts`), so only the map page's chunk pulls it in.
  One art pixel = one unit at zoom 0, top-left (0, 0), y down = negative lat
  (`worldMap/mapViewport.ts`, pure + unit-tested against Leaflet's own
  projection); `MapViewport` (`types/mapViewport.ts`) is the page's view
  (`scale` 1 = the whole picture, `centerX/Y` 0..1). Zoom runs from the
  whole picture to `MAX_MAP_SCALE` (4×, `data/worldMap/mapViewer.ts`) — past
  that the art only blurs, so there are **no tiles**: the stitched WebP is
  already the client's full resolution. The picture (img + hover highlight +
  SVG markers, scaled by `scale` so markers keep their screen size) is a
  React portal into a div the hook owns: it fills the box straight away and
  moves into Leaflet's overlay pane once Leaflet loads
  (`attachMapPicture.ts`, ImageOverlay done with public API). Wheel
  (`attachWheelZoom.ts`, our own — Leaflet's fires after `remove()`), keys
  (`data/worldMap/mapViewKeys.ts`, handled in `MapCanvas`, Leaflet's keyboard
  is off) and the +/− buttons (`MapZoomControls`, bottom-right, 44 px) all go
  through `attachZoomQueue.ts`: Leaflet ignores a zoom or view asked for
  mid-animation, so the queue runs the newest one when the zoom under way
  ends — never call `map.setView` / `setZoom` around it. Unmounting mid-zoom
  removes the map only once that zoom lands (`removeMapWhenStill.ts`: Leaflet's
  `remove()` leaves the zoom's end timer running, which throws). Double-click and box
  zoom are off (a click opens a zone). Unzoomed, `touch-action: pan-y` lets a
  finger scroll the page; zoomed it's `none` and the finger drags the map.
  **Theater mode** (`MapFullSizeButton` in the breadcrumb row, labelled "Theater
  mode" / "Exit theater mode"; `useMapTheaterMode`, owned by `WowWorldMapPage`;
  preference persisted in `localStorage` via `data/worldMap/mapTheaterMode.ts`):
  the SAME page with the map about three times bigger — never an overlay, never
  inert chrome or a scroll lock (operator: "theater mode like almost a new website"
  was wrong). The page drops `max-w-7xl` and the grid becomes
  `THEATER_GRID_CLASSES` (`lg:grid-cols-[minmax(18rem,1fr)_3fr]`: list column
  keeps its size, map column gets 3×); the panel is capped by
  `THEATER_PANEL_MAX_WIDTH` (`data/worldMap/mapTheaterLayout.ts`) so the whole
  picture fits the window height while sticky. Entering scrolls the map into
  view. `MapCanvas` receives `fullSize={theaterMode}` so the Esc chain applies
  (placing → selection → exit theater → zoom out); document-level Esc also
  exits unless `escapeTaken` (picking / selection). `useCarriedMapView` pins the
  current zoom + pan as a pending `restore` across the resize. Tests: `wowWorldMapViewport.test.ts`,
  `wowWorldMapZoomQueue.test.ts`, `e2e/mocked/wow-world-map-viewer.spec.ts`,
  `hooks/__tests__/useMapTheaterMode.test.ts`,
  `e2e/mocked/wow-world-map-theater.spec.ts`.
- **Navigation like the in-game map.** `zones.json` carries every map's UiMap
  `parent` (Azeroth `947` → continents → zones → capitals), `levels` and
  `territory`; `decodeMapTree` builds the tree. The viewed map lives in the URL
  (`?m=<uiMapId>`, pushed on navigation so browser Back = zoom out); with no `m`
  the page follows the player's zone. Browsing never changes the saved
  position — only a click on your own zone's map (or a confirmed "Set position
  here") does. Zoom out = Esc, the breadcrumb's Zoom out button, browser
  Back, the −/Reset buttons, "Zoom out to …" in the map menu, or **right-click**
  (as on the in-game map; P3 had moved it into the menu and the operator asked
  for it back, 2026-11-15). **Shift+right-click** opens the map menu.
- **Hit-testing** (`worldMap/mapHitTest.ts`, mirrors `C_Map.GetMapInfoAtPosition`):
  on a continent/world view the candidates are the children; on a zone view,
  its siblings. A candidate must cover the point with its mask
  (`mapMasks.json`, 120×80 bits from the zone's highlight art, zones only) —
  continents are covered via their child zones because their highlight art is
  only a coastline. Smallest area wins; a click that resolves to nothing never
  navigates.
- **Neighbour labels** (`worldMap/mapNeighbours.ts`): a zone's neighbours are
  the siblings its land actually touches — rays marched out from every border
  cell of its mask hit the first sibling outline (never a zone that is merely
  on the same picture). Each label sits on the side / at the point where that
  contact is. Labels live in a reserved band OUTSIDE the picture
  (`edgeLabelLayout.ts`, `MapEdgeFrame`), so they never cover markers, and are
  pushed apart / shared along the band so they never overlap —
  `wowWorldMapNeighbours.test.ts` checks every zone at several widths.
- **List ↔ map selection** (`hooks/useMapSelection.ts`): clicking / Enter on a
  result row opens that result's zone, zooms to it and highlights the marker
  (and the row); clicking a marker selects and scrolls to its row. A selection
  is let go of by clicking its row again, the row's "Clear" button, Esc (on the
  map Esc clears first and only zooms out when nothing is selected) or a click
  on the map. **Letting go puts the view back:** a row selection snapshots the
  view (map id + zoom + pan) first — selecting another row keeps the ORIGINAL
  snapshot — and every clear path (incl. Reset filters) restores it: the
  `?m=` pushes the selection made are undone with browser Back (`back(n)`, so
  history is as it was) and the zoom/pan is re-applied once that map is on
  screen. **Manual-navigation rule:** any map change the selection didn't
  make (zoom out, breadcrumb, neighbour label, map click, "Open a map",
  "Your zone"/"Destination" buttons, browser Back, changing your zone) or any
  hand zoom/pan (wheel, pinch, a drag on a zoomed map, the +/− buttons, arrow
  / +/− keys, "Reset zoom") while selected
  drops the snapshot — the player took control, so letting go only clears the
  highlight in place. A marker click on the map never moves the view, so it
  takes no snapshot of its own. "Reset filters" (`hooks/useFindFilters.ts`)
  restores the finding filters + map layers and clears the selection — never
  the "You" section (faction/class/zone/level/position).
- **Route planner — works like a maps app** (`RoutePlanner`, `hooks/useTripPlanner.ts`,
  `worldMap/trip.ts`, search in `worldMap/search.ts`): search an NPC, town,
  zone or coordinates ("Find an NPC or place" — name, title, kind like
  "cooking trainer", area; any word order, accent-insensitive; Enter on an
  exact place name takes the place) → a destination card → **Directions**
  opens From/To fields (From defaults to "Your location"; also any NPC /
  place / coords, or "Choose on map"), with Swap and "Set as my location".
  Every result row's "Directions to X" button makes that row the destination.
  - The trip lives in the URL: `to=` / `from=` = `npc:<id>` | `place:<placeId>` |
    `pt:<zone>,<x>,<y>` (no `from` = your location), `dir=1` = directions
    open. Legacy `?npc=<creature id | result id>` = `to=npc:` (the Cooking &
    Fishing trainers link with it — a test checks every trainer's id, area
    and coords against `classicServices.json`).
  - **A trip never changes the saved location** — only "Set as my location"
    does; with directions open a map click does nothing (use "Choose on map").
  - Where a place routes to: a town → its middle; a city/district → its map
    centre; a zone → its flight master for your faction, else its largest
    town, else its centre — the card says which ("Westfall has no single
    spot, so I'm routing to …").
  - The map draws A (green, start) and B (red, destination) and each leg:
    walk solid, fly dashed, boat/zeppelin/tram dotted. It fits the smallest map
    that shows the whole route (`commonMap`: an end's own map when its
    picture holds every point, else the nearest common parent).
- **"Where are you?"** (`WhereAreYou`, `worldMap/places.ts` + `where.ts`) takes a
  place ("Goldshire", "Stormwind", "sw"), the minimap's district + coords
  ("Old Town 78.4, 53.2" → the city's map), bare coords (on the zone already
  picked, with a one-click "use the city map" when a city shares that ground)
  or `/way`. Places = zones + capitals (map tree), towns (subzone centroids of
  the NPC data) and capital districts / short names from the hand-written,
  names-only `data/worldMap/placeNames.ts`. A town puts you at its middle and
  says so. Buildings ("Deepwater Tavern") and named areas no NPC stands in
  ("Menethil Keep") come from `data/worldMap/areas.json` — the walk graphs'
  room / sub-zone labels, a spot on the place's floor (with `z`), written by
  `scripts/wow_world_map/areas.py` after the walk graphs (rebuild alone with
  `python -m scripts.wow_world_map.areas`). A name an NPC town already has
  stays the town. Coordinates are shown only in an opened row and on the last
  directions step.
- Placement: a nested capital wins, then the flight-path name's zone, then the
  zone whose painted overlay covers the point. Classic NPCs never land on a
  Forever-only zone (`FOREVER_ONLY_ZONES`); those zones say "Not mapped yet".
- **Layers:** NPC services (`classicServices.json`), quest givers
  (`classicQuests.json` — creature/gameobject questrelation + quest_template;
  side from RequiredRaces, class quests from RequiredClasses) and dungeon/raid
  entrances (`classicDungeons.json`). Entrances come from the Classic Era
  client's AreaTrigger (the Forever client ships no dungeon triggers) joined to
  cmangos `areatrigger_teleport`; levels are Forever's own, from LFGDungeons →
  ContentTuning `MinLevelSquish`. Forever-only dungeons have no positions yet.
- **Layers panel** (`MapLayersControl` → `MapLayersPanel` / `MapLayerGroup` /
  `MapLayerToggle`): a "Layers (N on)" button top-left inside the map box (a
  sibling of the viewer, so its Esc never zooms the map) opens a card on wide
  screens and a bottom sheet (≤ 55dvh, Done) below `sm`
  (`MOBILE_SHEET_QUERY`). Layers are `data/worldMap/mapLayerIds.ts` (ids are
  stored — never rename) and `layerCatalog.ts` (defs, groups, marker colours,
  defaults: flight masters, inns, your class's trainers, dungeons). Every
  layer is backed by data we have: service subkinds + profession tags
  (`classicServices.json`), quest givers with a quest you can take now
  (level + 2), dungeon/raid entrances, boat/zeppelin/tram stops
  (`travel.json`), and herb / ore sample spots (one per node type per zone,
  from the crafting `classic/sources.json` `objectSpots`, lazy-loaded the
  first time the panel opens or a gathering layer is on —
  `worldMap/loadGatheringMapSpots.ts`), and rares (every Classic spawn of the rares in
  `data/rares/`, lazy-loaded the same way — see Rares). Never add a layer without data.
  Counts are per viewed map (`worldMap/layerMarkers.ts`: `markersByLayer`,
  `layerCounts`; your faction + neutral only, dungeons for all); a zero
  count greys the toggle but keeps its choice. Layer markers show on every
  map level; your results still only on zone maps; a "Show all" search
  replaces them. Saved in `mga.wowForever.worldMap.layers.v1`
  (`hooks/useMapLayers.ts`, parsed by `worldMap/mapLayerSettings.ts`);
  "Reset filters" resets the layers but keeps the level tint switch.
- **Where to level** (in the panel, `LevelFitControl`): the player's saved
  level (the You section's `level`, shared both ways) tints each continent
  zone (`ZoneFitTints`, through the zone's highlight art) right / too low /
  too high (`worldMap/zoneFit.ts`: right = min − 2 ≤ L ≤ max). Colour plus
  symbol (✓ ↓ ↑) and words (`data/worldMap/levelFit.ts`, legend
  `LevelFitLegend`). Ranges are `zones.json` `levels` — the Forever client's
  AreaTable exploration levels, outliers trimmed — tagged "Game files"
  (`ZONE_LEVELS_PROVENANCE`). Zones with no range (cities, new in Forever)
  are never tinted.
- **Zone level labels** (`ZoneLevelLabels`, `worldMap/zoneLabels.ts`) on
  continent maps: name + "5–10" / "City" / "New in Forever", at each zone's
  deepest mask point; labels that would overlap at the picture's on-screen
  size are dropped, biggest zones first (zooming in brings more back). Tests:
  `wowWorldMapLayers.test.ts`, `e2e/mocked/wow-world-map-layers.spec.ts`; specs
  that click a zone's ground switch layers off first
  (`e2e/mocked/fixtures/mapLayers.ts`).
- **My marks, my route, Share this view** (P3; browser-only, no server):
  - **Map menu** (`useMapPressMenu`, `MapContextMenu`): Shift+right-click (a
    plain right-click zooms out), a ~500 ms
    press with a finger (`LONG_PRESS_MS`; a ring fills from 150 ms; any drag
    > 6 px, a second finger or a page scroll cancels it; the browser's own
    long-press `contextmenu` is swallowed) or Shift+F10 / the menu key on the
    focused map (opens at the view's middle). Items: "Add a mark here",
    "Copy coordinates" (`x, y`, 0–100, one decimal) and "Zoom out to
    <parent>" (hidden at the root). Bottom sheet below `sm`. Also "Place a
    mark" (crosshair; Esc cancels) and "Add a mark at the map's centre" in
    the My marks panel for players who can't Shift+right-click or long-press.
  - **Marks** (`hooks/useMapMarks.ts`, pure CRUD in `worldMap/mapMarks.ts`):
    per map, localStorage `mga.wowForever.worldMap.marks.v1`, re-validated on
    read (`parseMapMarksStore`). Label (≤ 40 chars; any whitespace becomes
    one space and control / format characters are dropped by
    `lib/cleanUserText.ts`; rendered as text only) + a style from
    `data/worldMap/mapMarkStyles.ts` (style codes are in share links — never
    reuse one). Caps in `data/worldMap/mapMarks.ts`: 30 marks per map, 200 in
    all, 25 route stops. Delete / Clear route have Undo (until any other
    change or another map), never a confirm.
  - **Route** (`MapRouteList`, `worldMap/routeDistance.ts`): ordered stops of
    your own marks on one map, drawn as a numbered fuchsia line; reorder,
    remove, clear. Distances are **straight-line yards** (the directions'
    map ↔ world conversion, `mapToWorld` + `yardsBetween`) — no pathfinding,
    and the panel says so.
  - **Share link** (`worldMap/mapViewShare.ts`, `ShareViewButton`):
    `/wow-forever/map?m=<id>#view=1~<mapId>~<scale×100>.<cx×1000>.<cy×1000>~<layer codes ".">~<marks "_": x×10,y×10,styleCode,label>~<route indexes ".">`.
    Layer codes are `data/worldMap/mapLayerShareCodes.ts` (never reuse one).
    Labels percent-encoded incl. `~!'()*_`; one layer of an app's escaping is
    undone (`%7E` separators, or a whole-link encode — a marks field we wrote
    always has a ","). Decoding is strict (> 32000 chars — the biggest view we
    can make, encoded again, fits; a test checks it — wrong version,
    unknown map, bad numbers → null → "That shared map link doesn't work"
    notice); out-of-range values clamp, bad marks / route indexes drop.
    `hooks/useSharedMapView.ts` reads the fragment while rendering, puts the
    map in `?m=`, applies the zoom, PREVIEWS the layers (`useMapLayers`
    `preview` — never saved unless "Keep these layers") and strips the hash.
    The marks are a separate read-only set (dashed, `SharedViewBanner`) —
    "Save to my marks" ADDS them (duplicates skipped, a full map says how many
    didn't fit), never overwrites yours. The shared set lives in React state,
    so a reload drops it. Bump the version (and keep decoding v1) for any
    format change.
  - Tests: `wowWorldMapMarks.test.ts` (incl. hostile labels and links),
    `e2e/mocked/wow-world-map-marks.spec.ts`.
- Level rules (`worldMap/levels.ts`): trainers are never filtered by level;
  quests show when min level ≤ your level + 2; dungeons are coloured by the
  Classic con bands (grey/green/yellow/orange/red) and flagged "too low to
  enter" below the required level.
- Directions = travel-time search over walking, flight paths (fewest hops,
  then distance), boats/zeppelins and the Deeprun Tram (Stormwind ↔
  Ironforge — its stops are the Classic Era client's tram-entrance area
  triggers, see `travel.py`; the ride time is an estimate). "Flight paths:
  All / Only ones I know / None" (`FlightPathChoice`) limits which flight
  masters a route may use — a multi-hop flight only goes through ones you
  know, as in game; the choice and the ticked list live in
  `mga.wowForever.worldMap.travel.v1` (`hooks/useTravelSettings.ts`). Every
  flight step keeps the "flight paths must be discovered first" caveat.
- **Walks follow the ground** (`worldMap/walkGraph.ts`, `walkSteps.ts`,
  `hooks/useWalkGraphs.ts`): `public/wow-walk/<mapId>.walk` (gzipped, loaded
  only while directions are open for that continent) is a graph of walkable
  patches built from the Forever client's terrain, buildings and doodads
  (Recast navmesh), each labelled with its room / sub-area, indoor or not, and
  whether its zone is a capital city, plus lifts and same-map portals. It also
  holds the walk cost between every pair of travel
  hubs, so planning never searches once per hub. A walk leg is drawn as its
  real path and gets "Step by step" sub-steps ("Go into The Great Forge and
  head …", "Ride the lift up to …", "Step on the teleporter up …"); indoors
  and in capital cities they go turn by turn ("Turn left and head west,
  ~80 yd"). Hovering a step highlights its leg.
  - **Inside a cave or building** (`worldMap/insideRuns.ts`, `InsideSketch`):
    a stretch of a walk on indoor ground (≥ 40 yd or ≥ 2 lines; a capital
    city's buildings only when the walk ends in there) gets an open "Inside
    <name> · ~N yd, going down ~M yd" sketch in the walk step — the route over
    the indoor floor around it (`RouteSketch`, shared with dungeon interiors),
    shaded by height (lighter = higher), with numbered markers matching its
    lines; hovering / focusing / tapping a line picks out its stretch.
  - **Room labels** (`walk/floors.py`, `walk_graph.py`): a patch is in the
    WMO group whose walkable floor is right under it (never bounding boxes —
    they swallow the street outside). Indoor = the group's interior flag and
    its `WMOAreaTable` row NOT flagged `0x4` (open air). Don't use a roof
    test or the interior flag alone: Stormwind's streets are interior groups
    of the city WMO with arches and trees over them.
  Where the graph can't join two ends (or the file failed to load — the
  panel says so with Retry) the walk falls back to a straight line and the
  footnote says so. NPCs, quest givers and dungeon entrances carry a `z`
  column so an end snaps to the right floor.
  - **Generated** by `python -m scripts.wow_world_map.walk <mapId> ...`
    (also run by `scripts.wow_world_map.build` unless `--no-walk`; needs
    `npm install` for `recast-navigation` and the dev-group numpy). Stages
    cache per client build under the download cache. Travel hubs snap to
    the largest ground in reach; a boat / zeppelin stop snaps to the highest
    non-water ground within 40 yd and not above the vehicle (the pier, the
    tower top) — a hub the log calls "off the walk graph" walks straight.
    Layout in `walk/export.py`; `tests/test_wow_walk_graph.py`.
  - **Dungeon interiors** ("Inside · bosses & routes" on an entrance row,
    `InstanceInterior` / `InteriorBossRoute` / `RouteSketch`,
    `worldMap/interiors.ts`, `hooks/useInteriors.ts`): each instance map has
    its own `public/wow-walk/<instance map id>.walk` (meta `instance: 1`;
    hubs `e<trigger>` = where an entrance puts you, `b<encounter>` = a boss),
    built from `classicInteriors.json` (`scripts/wow_world_map/interiors.py`:
    Forever `DungeonEncounter` rows with DifficultyID 0 **and** 1 together, in
    OrderIndex order — the client splits one dungeon across both (Gnomeregan's
    Grubbis, Blackfathom's last three bosses are 1); 198/201/215 are other
    modes, left out — + cmangos spawns matched by name;
    group encounters use a stand-in creature, `_STAND_INS`). A boss is listed
    under the entrance it's the shortest walk from (Dire Maul / Scarlet
    Monastery wings never route into each other); routes start from the boss
    before (default) or the entrance (`mga.wowForever.worldMap.interior.v1`).
    Bosses with no fixed spawn say so, never a guessed spot; doors needing a
    key are flagged on the step that passes them (doors aren't in the
    navmesh). A WMO-only map's building is placed by its WDT with **no
    map-origin offset** (`terrain.global_wmo`); dungeon anchors snap to the
    nearest floor (`clusters.snap_inside`), never "the largest ground", which
    outside a castle is the zone's terrain. Dungeons use a finer navmesh
    (`navmesh.mjs --fine`, ~0.35 yd cells, the player's 0.3 yd radius) so
    narrow spiral stairs survive (Shadowfang's tower); finer still splits
    Blackrock Depths. Two **one-way** edge kinds exist only in dungeon files
    (kind ≥ 3 goes a → b only, in `export._adjacency` and `decodeWalkGraph`):
    `teleport` (an unpaired same-map area trigger — Naxxramas' Frostwyrm
    Lair) and `drop` (`walk/drops.py`: off an open navmesh edge down 2–20 yd
    onto floor past it — Wailing Caverns' gap to Serpentis, Grobbulus → Gluth).
    A drop is added only on the way to a boss's floor nothing else reaches,
    never as a shortcut. Rebuild with
    `python -m scripts.wow_world_map.walk --interiors [mapId ...]`.
- **Companion addon** `apps/mygamingassistant/addons/MGACompanion` (Interface
  16001): `/mga way <uiMapID|zone name> <x> <y> [label]` sets the in-game map
  pin. The page's "Copy in-game waypoint" buttons emit that command.
- **Captured locations (Forever ground truth):** the addon's `Capture.lua`
  records — out of combat only, never hostile units — titled NPCs you target or
  mouse over within interact range (plus what they offer: trainer, flight
  master, bank, auction house, stable, repair), quest givers you talk to (with
  their quests) and dungeon entrances you walk through, into SavedVariables
  `MGACompanionDB` (`/mga captures` shows the count). The operator imports
  `WTF\Account\<account>\SavedVariables\MGACompanion.lua` on the map page
  (signed in, full-auth mode only): it is parsed in the browser
  (`worldMap/capture/` — a data-only Lua table reader, never `eval`),
  classified into the map's service subkinds, then `POST /api/wow/map-captures`
  upserts by `capture_key` (newer `captured_at` wins). `GET` is public in both
  modes; the page merges captures over Classic rows (`applyCaptures.ts`): same
  npc id / instance id, else same name + zone; matched rows keep their Classic
  id, subkind and levels and show a "Seen in game <date>" badge. If the GET
  fails the page says so and shows Classic only — never localStorage.
- **Publishing captures to prod (serve-only, no import route):** locally run
  `python -m app.cli export-wow-captures` → commit
  `backend/data/wow_map_captures.json` → the deploy's `post_deploy_commands`
  run `import-wow-captures`, which mirrors the pack (a full snapshot: captures
  absent from it are deleted; an empty pack deletes nothing).

## Fixture Loading

Fixture JSON files live in `app/fixtures/`. Load them via CLI:

```bash
python -m app.cli load-fixtures
```

This is idempotent — re-running is safe (upserts by slug).

## Commands

**Backend** (from `apps/mygamingassistant/backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload --reload-dir app --port 8004
python -m app.workers.scheduler_worker   # the scheduled jobs (the API never runs them)
alembic upgrade head
alembic revision -m "description"
pytest

# Load fixture data
python -m app.cli load-fixtures
```

**Backend dependency management**:
```bash
uv sync                                                # first-time setup
uv add <pkg>                                           # add dep
uv export --format requirements-txt --no-hashes \
  --no-emit-project --output-file requirements.txt    # regenerate after dep changes
git add pyproject.toml uv.lock requirements.txt
```

**Frontend** (from `apps/mygamingassistant/frontend/`):
```bash
npm run dev       # Dev server on :5176 — requires backend on :8004
npm run build     # TypeScript check + Vite build
npm run typecheck
npm run lint
npm test
npm run typecheck:e2e
npx playwright test -c playwright.layout.config.ts               # e2e/mocked/, no backend (CI runs it)
npx playwright test -c playwright.layout.pr.config.ts            # the short list for PRs that don't touch the website
npx playwright test -c playwright.layout.serve-only.config.ts    # e2e/mocked-serve-only/, VITE_SERVE_ONLY=true
npm run test:e2e                                                 # the rest of e2e/, needs the backend on :8004
```
A spec goes in `e2e/mocked/` when every request it makes is stubbed. Specs that sign in, seed through
`/api/_test/*`, or check a live endpoint stay in `e2e/`.

**API client** (from the monorepo root):
```bash
npm run typecheck --workspace=@mygamingassistant/api-client
npm run lint --workspace=@mygamingassistant/api-client
npm test --workspace=@mygamingassistant/api-client
```
The lineup library's RTK Query slices (`gamesApi`, `lineupsApi`, `lineupPackagesApi`) and their
types (`types/game`) live in `apps/mygamingassistant/api-client`, for the website and a later phone app.
Import them as `@mygamingassistant/api-client/<dir>/<file>`. They inject into `@platform/core`'s
`baseApi`, the same instance `@platform/ui` re-exports, so the web store needs no change. The package
must stay platform-neutral (no DOM or `window`; the lineup library's query strings go in axios `params`).
The WoW code is under `src/wow/` (see the WoW Forever section).
File uploads (the presigned PUT) stay in the web hooks. `sourcesApi`, `schedulerApi` and their types
(`types/source`, `types/scheduler`) are operator-only and stay in `frontend/`.

**Mobile** (from `apps/mygamingassistant/mobile/`; needs Node 22):
```bash
npx expo run:android   # or run:ios: a development build, once per device; not Expo Go (see the root CLAUDE.md)
npx expo start         # serves the development build, against the live API; set EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_WEB_BASE_URL for a local backend
npm run typecheck
npm run lint
npm test
EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK=1 npm run doctor
```
A running Metro does not serve edits made after it started (observed from a worktree whose `node_modules` is linked, including plain app-source edits): stop it by its exact PID and start it again (`npx expo start --clear --port <port>`) after each edit, then reopen the app, before judging a screenshot. Check the bundle by fetching it and grepping for a new identifier.
Card titles (a game's name, a map's name) pass `maxFontSizeMultiplier={CARD_TITLE_MAX_FONT_SCALE}` (2): past that a one-word name such as VALORANT is wider than its card and breaks mid-word on iOS at Accessibility XXXL. The map grid is one card to a row at a large text size (`useMapColumns`); the Games tab and the map grid are the only users, so a new card title does the same.
The phone app is the public library with **no sign-in** (`mobile_sign_in: false` in `app.yaml`), like the
production website (`SERVE_ONLY=true`): no `/auth/mobile` routes, no `app/sign-in.tsx`, no session, and
`test_conformance_client_errors.py` fails if any of them comes back. It still reports crashes to `POST /errors`. The operator's
pages (`/login`, `/sources`, `/review`, `/settings`, `/security`, the lineup and zone editors, the CS2 setup pages)
stay on the website, and `/live/cs2` on the desktop app: `mobile/screen-map.yaml` says so for each.
Tabs follow the website's public nav (`frontend/src/constants/nav.ts` `PUBLIC_NAV_PATHS`): Games, Packages and More.
The phone app never has a screen, tab, menu row or card that just opens the app's own website: build it natively or leave it out.
More lists Support MyFreeApps and the app version. WoW Forever has its own stack (`mobile/app/(app)/wow-forever/`, screens in
`mobile/src/features/wow/<feature>/`): a page joins `PHONE_WOW_PAGES` (`mobile/src/constants/wowMenu.ts`) with its route file and
`screen-map.yaml` screen (and a `PHONE_WOW_DESCRIPTIONS` menu line when the website's names things the app lacks or runs past two
lines), one with a page per entry also joins `PHONE_WOW_DETAIL_PAGES`, and a link to another feature's page goes through
`wowPhoneHref` / `WowLink`, so nothing links to a page that isn't built. Every WoW screen ends with `WowScreenFooter`. The other
WoW pages stay `not_on_mobile: Not built for the phone yet.`, and a link to one gets a notice with the way to the WoW menu.
Hunter pets shows one list at a time (`?view=families|abilities|beasts`, replaced; with none, a linked `q` or `family` picks it,
`utils/petsView.ts`). Its beast search stays on the screen: the address only starts it off, and a different linked `q`
replaces it. The beasts' family and sort are behind the shared Filters button.
Ask (`/wow-forever/ask`) runs the website's chat: the hooks and tool code are `api-client`'s, so the phone only draws them. Its human check
(`shared/HumanCheck`, also Suggest's) passes `action="wow-chat"` to `@platform/mobile`'s `TurnstileChallenge`, because the relay rejects a token
minted for another action. The walk graphs are not bundled (walked routes fall back to straight-line estimates), the cards' "Route there" opens the
phone's Directions (`dir=1`), and the hub's ask box and its `?q=` hand-off are not on the phone. Test its answers with the relay mocked (`wowAsk.test.tsx`
with `test-support/wowAskRelay.ts`); never send a question to production from a simulator.

## Architecture Rules

**No register route.** `fastapi_users.get_register_router()` is never mounted.

**Seed user.** `_on_startup()` calls `seed_operator_user()` which checks for
`SEED_USER_EMAIL` + `SEED_USER_PASSWORD_HASH` in production and creates the user only while
the deployment has never been seeded (no row in `operator_seed`; the shared
`platform_shared.services.operator_seed_service`). If either env var is absent in production,
the app refuses to start. An owner who deletes the account in the app (`DELETE /users/me`)
stays deleted across restarts: the marker row has no foreign key to the user, so the deletion
leaves it. To bring the account back on purpose, run on the server (the account starts empty;
refuses if that email already has an account):

```bash
docker compose exec api python -m app.cli seed-operator
```

**Layered:**
- Routes → Services → Repositories; never import ORM/DB in route handlers
- One model per file, one schema per file

**Enums:**
- All enums are `String(N)` + `CheckConstraint("col IN (...)")` — never SQLAlchemy Enum type
- Table names are singular (`game`, `map`, `user` — matches MBK convention)

**Timestamps:**
- `DateTime(timezone=True)` on every datetime column
- `created_at` + `updated_at` with both Python and server defaults

**UUIDs:**
- `uuid.uuid4()` Python default — never `uuid-ossp` Postgres extension

**Form labels:**
- A `<label>` stacked over its field in a `space-y-*` wrapper needs `block` — inline, it sits beside a
  width-capped input with no gap. `e2e/fixtures/labelsAboveControls.ts` (`expectLabelsAboveControls(page)`)
  checks it; the guild Roster / Who can craft? / Help each other tests call it.

## Authentication Model

MGA uses **public-read / auth-write** routing. The lineup library is publicly
browsable; mutations require operator login. This is an MGA-specific Tier 3
divergence from MBK / MJH (which remain fully auth-gated — they handle personal
financial / job-hunt data). Rationale: single-user content curation works better
as a public knowledge base — read-many, write-one.

### Backend route split

Each `app/api/*.py` module that has both reads and writes exports two routers:

```python
# Public — no auth dependency
public_router = APIRouter(prefix="/api", tags=["..."])

# Operator-only — Depends(current_active_user) at router level (NOT per-handler)
auth_router = APIRouter(
    prefix="/api",
    tags=["..."],
    dependencies=[Depends(current_active_user)],
)
```

Modules that are purely public (e.g., `games.py`) export a single `router`.
Modules that are purely operator-gated (e.g., `sources.py`, `scheduler.py`)
export a single `router` with the auth dependency at the router level.

`main.py` mounts both routers from split modules:

```python
app.include_router(lineups.public_router)
app.include_router(lineups.auth_router)
```

**Why router-level dependencies, not per-handler:** adding new auth-required
handlers cannot accidentally regress to "no auth" — the gating is declared
once on the router. This is the no-bandaid approach (see
`rules/no-bandaid-solutions.md`).

### Endpoint inventory

| Surface | Public | Auth |
|---|---|---|
| `/api/games/*` | All | — |
| `/api/lineups` (list/detail/zone-density) | GET on accepted only | non-accepted via `/api/lineups/{id}/admin` |
| `/api/lineups/*` mutations | — | All (upload-url, POST, PATCH, DELETE, classify, accept, hide, bulk-accept, pending) |
| `/api/lineup-packages` | GET + `/pin` (no server state) | POST / PATCH / DELETE |
| `/api/sources/*` | — | All |
| `/api/wow/items/extract` | POST, both modes (Claude reads an item screenshot/text; Turnstile + per-IP limit + durable daily cap; 503 `item_reader_unavailable` when unconfigured) | — |
| `/api/wow/feature-requests` | GET board + `/{id}` (public stories only), POST submit (Turnstile + per-IP + inbox guard + daily cap; 503 `feature_requests_unavailable` when unconfigured), POST/DELETE `/{id}/vote` — both modes | — |
| `/api/wow/chat/turn` | POST, both modes (the "Ask" chat relay: 64 KB body cap, signed ticket, per-IP limits, Turnstile on new messages, durable token budgets; 503 `chat_unavailable` when unconfigured) | — |
| `/api/errors` | POST, both modes (error reports from the phone app only; MGA's web frontend sends none. Reads a token if sent but never needs one, so the signed-out phone app works; limits per signed-out IPv4 address / IPv6 /64, per IPv6 /48, app-wide hourly caps, and a 20,000-row signed-out ring buffer (oldest deleted to make room); a 64 KB body cap at Caddy; no Turnstile because a crash reporter can't show one; stored in `client_error_reports`, skipped by the audit log, pruned after 30 days. **Report text is untrusted anonymous input:** any future reader must render it only as escaped text (never as HTML or a link), neutralise leading `=` `+` `-` `@` in CSV exports, and treat it as untrusted data if an agent/LLM reads the table. Sort/triage by `created_at`, not the sender-supplied `occurred_at`) | — |
| `/api/wow/guilds/{slug}/refresh` | POST, both modes ("Refresh now" for the operator's one guild; any other slug is a 404; per-IP look-up limit plus 5 refreshes / 10 min per IP; one refresh per cooldown per guild, 202 started / 200 cooldown; the re-pull runs in the background) | — |
| `/api/wow/sim-export/members`, `/api/wow/sim-export/cache`, `/api/wow/sim-export/results` | — | The sim runner only, both modes: bearer `SIM_EXPORT_TOKEN` (404 while unset, 401 wrong). GET members is the level-60 members' sim inputs; GET cache is the stored cache keys; POST results stores one member's sim results (only for the sheet they wear now, else 409 `stale_sheet`; reposting changes nothing; older sheets' rows are dropped). Stored in `wow_sim_baseline` / `wow_sim_result`, skipped by the audit log |
| `/api/wow/guilds/{slug}/sim` | GET, both modes (every simulated upgrade and trade-off per member and slot, and every simulated enchant, plus the names of others with an effect left out, and each resistance fight's apart in `resistance`; same guild, per-IP limit and member visibility as `/help`; results for gear no longer worn are left out) | — |
| `/api/donations/kofi-webhook` | POST, both modes (shared transparency router; Ko-fi's form body must carry the configured `KOFI_VERIFICATION_TOKEN`, else 401 `invalid_verification_token`; MGA has no token set, so it answers 404 `transparency_writer_not_configured` and records nothing) | — |
| `/api/discord/interactions` | POST, only with `DISCORD_ENABLED=true` (absent, 404, otherwise). Discord's calls, gated by Ed25519: the `X-Signature-Ed25519` signature over timestamp + raw body must verify against `DISCORD_PUBLIC_KEY`, and the timestamp must be within 300 s of the server clock, else 401. Nothing is read from an unsigned body | — |
| `/api/wow/raids/{web_id}/plan` | GET, and PUT save, only with `DISCORD_ENABLED=true`. The raid leader's signed, expiring per-raid plan link (Authorization header; 403 invalid / expired) is required; 60 requests / min per IP | — |
| `/api/wow/feature-requests/triage/*` | — | Superuser (`current_superuser`), BOTH modes. The one operator write surface in serve-only prod |
| `/api/wow/map-captures` | GET, both modes (World Map locations captured in Forever) | POST import (full-auth only; prod gets captures via the committed pack) |
| `/api/wow/prices` | GET, both modes (one US auction house's prices from Blizzard, `?server=pvp&faction=alliance\|horde\|neutral`, default PvP · Alliance; only mapped servers; refreshed by the scheduler; per-house ETag + 10-min cache) | — |
| `/api/wow/prices/refresh` | GET (refresh state, no-store) and POST ("Refresh now" for one house; 10-min cooldown, 5/10 min per IP; 202 / 200 cooldown or refreshing / 503 / 429), both modes | — |
| `/api/wow/characters/{slug}`, `/api/wow/characters/{slug}/render.png`, `/api/wow/characters/{slug}/quests/completed` | GET, both modes (a Forever character's profile + gear, their cropped render, and the quest ids they completed, from Blizzard by name; per-IP limit, 5-min cache) | — |
| `/api/wow/server-status`, `/api/wow/server-status/history` | GET, both modes (live status from Blizzard, 60-s cache; 7 days of recorded status per ruleset) | — |
| `/api/wow/icons/{build}/{fdid}.webp` | GET, both modes (in-game icons streamed from object storage; year-long immutable cache, 404 + no-store when unpublished) | — |
| `/api/wow/satellite/{build}/{uiMapId}.webp` | GET, both modes (World Map satellite pictures, same service and cache rules as icons) | — |
| `/api/scheduler/*` | — | All |
| `/admin/*` | — | All |
| `/users/me*` | — | All (serve-only: `GET /users/me` only) |
| `/auth/*` login/forgot/reset/verify | Yes (serve-only: `/auth/jwt/login` + `/auth/totp/login` only) | — |
| `/auth/jwt/logout`, TOTP setup/verify/disable/status | — | Yes (both modes) |
| `/_test/*` (when `MGA_ENABLE_TEST_HELPERS=1`) | — | `reset-rate-limit`, `seed-lineup` etc. |
| `/health`, `/version` | Yes | — |

**Serve-only exception:** players never sign in to serve-only prod, but the
operator does — `_mount_serve_only_operator_routes` in `app/main.py` mounts a
minimal operator surface: JWT + TOTP login (same per-IP throttle, lockout and
TOTP challenge as full mode, via the shared `_mount_operator_login_routes`),
logout, `GET /users/me` and the TOTP management routes. No register,
forgot/reset/verify, or lineup/source write routers. Login needs no Turnstile
(full mode only puts it on forgot-password). The only operator API on top is
triage. In the serve-only frontend `/login` is reachable but linked from
nowhere; signed in, the guest shell stays and adds only Triage, Two-factor
(`/security`, 2FA only) and Sign out (`ServeOnlyOperatorActions`). No content or
auth write routers in serve-only; any public input sink must be listed in the inventory above with its
limits, and in `tests/test_serve_only_write_routes.py`, which walks the mounted routes (including those hidden from the OpenAPI schema) and fails on any new write route or sub-app.

The public `GET /api/lineups/{id}` returns 404 on `pending_review` or `hidden`
lineups so their presigned screenshot URLs don't leak before the operator
accepts them. The operator can still inspect any lineup via the auth-only
`/api/lineups/{id}/admin`.

### Frontend gating

The SPA loads for everyone — no global login redirect. Two gates:

- **`<AuthRequired action="...">`** wraps write-surface routes in `routes.tsx`.
  When unauthenticated, renders a centered card explaining what auth unlocks
  + a "Sign in" button that routes to `/login` carrying the current pathname
  so Login can return the user here on success.
- **`<RootLayout>`** swaps between `AppShell` (authenticated) and `GuestShell`
  (unauthenticated). The guest shell shows a "Sign in" CTA in place of the
  user dropdown and a filtered nav (only `PUBLIC_NAV_PATHS` from
  `constants/nav.ts`).

When changing the auth status of an endpoint, also update the frontend route
wrapping and the nav inclusion list — keep the backend and frontend gates
aligned so users don't see "Sign in" prompts for pages that are actually
public, or empty pages where they expected to see content.

## Deployment

**VPS path:** `/srv/myfreeapps/apps/mygamingassistant`

**Required env files (must exist on VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/mygamingassistant/.env` | Compose-level — only `DB_PASSWORD` |
| `apps/mygamingassistant/backend/.env.docker` | App-level — all other secrets; see `backend/.env.docker.example` |

**Critical env vars:**

| Var | Required | Notes |
|---|---|---|
| `SEED_USER_EMAIL` | Yes (prod, both modes — serve-only too, for triage sign-in) | Operator login email |
| `SEED_USER_PASSWORD_HASH` | Yes (prod) | bcrypt hash — generate with `python -c "import bcrypt, getpass; print(bcrypt.hashpw(getpass.getpass().encode(), bcrypt.gensalt()).decode())"` (prompts for the password) |
| `SECRET_KEY` | Yes | JWT signing key — generate with `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Yes | Fernet key for PII — generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `DATABASE_URL` | Yes | Full async postgres URL |
| `TURNSTILE_SECRET_KEY` | Optional | Forgot-password (full-auth) + the public WoW item reader + feature-request submit. In serve-only/production both answer 503 without it (no boot guard) |
| `TURNSTILE_SITE_KEY` | Optional | Public site key. The prod bundle gets it from the GitHub Actions variable `MYGAMINGASSISTANT_VITE_TURNSTILE_SITE_KEY` (registry build), not from `.env.docker` |
| `ANTHROPIC_API_KEY` | Optional | Classifier + WoW item reader + feature requests. Missing → both answer 503 (no boot guard) |
| `CLAUDE_ITEM_EXTRACTOR_MODEL` | Optional | Defaults to `claude-haiku-4-5-20251001` |
| `WOW_EXTRACT_DAILY_CAP` | Optional | Global item-reader Claude calls per UTC day (DB-backed). Default 300; `0` switches the reader off |
| `ITEM_EXTRACT_RATE_LIMIT_THRESHOLD` / `_WINDOW_SECONDS` | Optional | Per-IP item-reader limit (threshold at least 1). Default 20 per 3600 s |
| `WOW_FEATURE_REQUEST_DAILY_CAP` | Optional | Global feature-request Claude calls per UTC day. Default 100; `0` switches submitting off (board + votes still work) |
| `CLAUDE_FEATURE_REFINER_MODEL` | Optional | Defaults to `claude-haiku-5-5` |
| `WOW_FEATURE_SUBMIT_RATE_LIMIT_PER_HOUR` / `_PER_DAY`, `WOW_FEATURE_VOTE_RATE_LIMIT_PER_HOUR` | Optional | Per-IP limits (each at least 1). Defaults 5 / 20 / 60 |
| `PUBLIC_READ_RATE_LIMIT_THRESHOLD` / `_WINDOW_SECONDS`, `PUBLIC_ASSET_RATE_LIMIT_THRESHOLD` / `_WINDOW_SECONDS` | Optional | Limits on the signed-out reads (games, lineups, packages, map captures, prices, server status, feature board) and assets (icons, satellite tiles, Discord raid art); each at least 1, one budget per IPv6 /48 or IPv4 address (no per-/64 share). Defaults 6000 / 300 s and 30000 / 300 s, sized for the whole Discord Activity, whose users can share one Discord proxy address; a refusal logs a throttled WARNING naming the route. Forgot-password 5 / h, reset-password its own 20 / h, request-verify-token/verify 10 / h (`platform_shared.core.account_flow_limit_constants`) |
| `DISCORD_INTERACTIONS_RATE_LIMIT_PER_MINUTE` | Optional | Per-network limit on `POST /discord/interactions` requests that fail the signature check (signed ones never count: they all come from Discord's servers); a refusal logs a throttled WARNING. At least 1. Default 600 |
| `DISCORD_INTERACTIONS_PER_USER_PER_MINUTE` | Optional | Signed interactions per Discord user a minute; past it the user gets a private "slow down" reply (autocomplete: no suggestions) and a throttled WARNING is logged. At least 1. Default 120 |
| `CLAUDE_WOW_CHAT_MODEL` | Optional | "Ask" chat model. Defaults to `claude-haiku-5-5`. The chat sends `thinking: disabled`, so an override must accept it |
| `WOW_CHAT_MAX_TOKENS` | Optional | Output cap per chat reply. Default 800 |
| `WOW_CHAT_DAILY_TOKEN_CAP` / `WOW_CHAT_IP_DAILY_TOKEN_CAP` | Optional | Weighted tokens per UTC day, global / per network (DB-backed). Defaults 2,500,000 / 250,000; `0` switches the chat off |
| `WOW_CHAT_TURN_RATE_LIMIT_PER_HOUR` / `_PER_DAY`, `WOW_CHAT_CONTINUATION_RATE_LIMIT_PER_HOUR` | Optional | Per-IP limits (each at least 1). Defaults 20 / 60 / 60 |
| `WOW_PRICE_REFRESH_ENABLED` | Optional | Default `true`. Refreshes the auction-house prices from Blizzard every `WOW_PRICE_REFRESH_INTERVAL_HOURS` (default 3) and at boot — also in serve-only prod, whatever `SCHEDULER_ENABLED` says. `false` stops refreshing; `GET /api/wow/prices` keeps serving what's stored |
| `BLIZZARD_CLIENT_ID` / `BLIZZARD_CLIENT_SECRET` | Yes (prod, when `WOW_PRICE_REFRESH_ENABLED=true`) | Blizzard Game Data API client (develop.battle.net → API Access). The `scheduler` container refuses to boot without them while the price refresh is on. Secrets — never log or paste them |
| `WOW_SERVER_STATUS_RECORDING_ENABLED` | Optional | Default `true`. Records realm status every 5 min for the server status page's history (also in serve-only prod). `false` stops recording; the page keeps showing what's stored |

**Scheduler:** APScheduler runs ONLY in the one-replica `scheduler` compose service
(`python -m app.workers.scheduler_worker`). The API runs `uvicorn --workers 2` and never
starts one — a scheduler per worker ran every job twice. The worker writes each job's
next run to `scheduler_job` every 15 s (`GET /api/scheduler/status` reads it; a report
older than 45 s means "not running") and starts runs the API asked for
(`POST /api/scheduler/trigger/{job_id}` sets `run_requested_at`). A restart resumes each
job's cadence from that table, so frequent deploys never postpone the daily purges.
Healthcheck: a shell age test on the heartbeat file (`app.yaml` `healthcheck`, equal to `app/core/scheduler_constants.py`); the
deploy waits for it. Three failed ticks in a row exit the process and Docker restarts it.

**After first deploy:**
```bash
# On VPS, seed fixtures
docker compose -f apps/mygamingassistant/docker-compose.yml exec api \
  python -m app.cli load-fixtures
```

**Routing:**
- Domain: `mygamingassistant.myfreeapps.org`
- Host Caddy proxies to docker Caddy on `127.0.0.1:8096`
- Docker Caddy owns `/api/*` → backend proxy, SPA fallback, security headers

**Health check:**
```bash
curl http://127.0.0.1:8096/health
```

## Phase Plan

- **Phase 1 (current):** Scaffold — auth, domain models, fixture data, stub API routes, frontend stubs
- **Phase 2:** Full lineup CRUD — upload screenshots, position sources on minimap, annotate
- **Phase 3:** Lineup viewer — overlay on minimap canvas, filter by utility/site/zone
- **Phase 4:** Packages — group lineups into named sets, share/export
- **Phase 5:** AI suggestions — generate lineup descriptions with Claude
- **Phase 6:** Multi-game analytics — compare lineup coverage across maps
- **Phase 7:** Desktop shell — Tauri wrapper for native-app feel

## Discord Bot

MGA uses an **HTTP-interactions** model — no gateway, no persistent WebSocket. Discord
POSTs signed requests to `https://mygamingassistant.myfreeapps.org/api/discord/interactions`
(Caddy strips `/api`, FastAPI handles `/discord/interactions`).

### Activation

1. Create a Discord application at https://discord.com/developers/applications
2. Set in `backend/.env.docker`:
   ```
   DISCORD_ENABLED=true
   DISCORD_APPLICATION_ID=<General Information → Application ID>
   DISCORD_PUBLIC_KEY=<General Information → Public Key>
   DISCORD_BOT_TOKEN=<Bot → Reset Token>
   DISCORD_DEV_GUILD_ID=<optional, your dev server ID for instant command propagation>
   ```
3. Register slash commands (run from inside the container or with the venv active):
   ```bash
   # Register globally (~1h propagation):
   python -m app.cli discord-register-commands

   # Register to a specific guild (instant):
   python -m app.cli discord-register-commands --guild 1234567890
   ```
4. **After deploy**, set the Interactions Endpoint URL in the Developer Portal:
   ```
   https://mygamingassistant.myfreeapps.org/api/discord/interactions
   ```
   Discord sends a PING when you save; the endpoint must return `{"type":1}`.

### Raids and dungeons

`/raid-admin create raid:` schedules any raid or dungeon in `services/wow/raid_catalog.py`
(`INSTANCES` = `RAIDS` then `DUNGEONS`; dungeons default to 5, Upper Blackrock Spire 10).
37 is past Discord's 25-choice cap, so `raid` (create, and the attendance / export
filter) is an autocomplete (`search_instances`, every typed word must match). A new key
goes in the catalog, `RAID_KEYS` in `models/wow/wow_raid_event.py` and a migration for
`ck_wowraidevent_raid_key` (keys fit `String(20)`). Dungeons have no banner art and get the
plain reminder DM, not a consumables checklist (those are per raid).

### Local testing with cloudflared

Discord requires a public HTTPS URL for the Interactions Endpoint. Use `cloudflared`
to expose the local backend:

```bash
# In one terminal — start the backend
uvicorn app.main:app --reload --port 8004

# In another terminal — create a tunnel
cloudflared tunnel --url http://localhost:8004
# Cloudflared prints: https://<random>.trycloudflare.com

# Construct the interactions URL (backend path, no /api prefix needed with tunnel):
# https://<random>.trycloudflare.com/discord/interactions
```

Set the Interactions Endpoint URL to `https://<random>.trycloudflare.com/discord/interactions`
in the Developer Portal **→ General Information** and click **Save Changes**. Discord
will send a PING — if the backend returns `{"type":1}` the URL is accepted.

Note: the tunnel URL changes every session. You must re-register it in the Portal
each time. **Do not use this URL in production** — set the production URL after deploy.

### Architecture

| Layer | File |
|---|---|
| Route (Ed25519 verification, dispatch) | `app/api/discord_interactions.py` |
| Dispatcher (command/component registry) | `app/services/discord/dispatcher.py` |
| Command handlers | `app/services/discord/commands/*.py` |
| Command definitions (API payload shape) | `app/services/discord/commands_spec.py` |
| Shared primitives (platform_shared) | `packages/shared-backend/platform_shared/services/discord/` |

### Adding a new slash command

1. Add a handler in `app/services/discord/commands/<name>.py`
2. Register it in `app/services/discord/dispatcher._COMMAND_HANDLERS`
3. Add the definition in `app/services/discord/commands_spec.ALL_COMMANDS`
4. Re-run `python -m app.cli discord-register-commands`

`discord-register-commands` bulk-overwrites the global commands but **keeps the
`PRIMARY_ENTRY_POINT` command** that Discord creates when Activities are enabled
(`overwrite_global_commands_preserving_entry_point` in
`platform_shared/services/discord/commands.py`). Never drop that preservation:
Discord rejects a bulk overwrite that removes the Entry Point command, so every
deploy's post-deploy command would fail.

## Discord Activity

The same Discord application also runs MGA as an **Activity**. From the App
Launcher (voice or text channel), Discord iframes the SPA at
`https://1555249458542022666.discordsays.com`, its proxy for
`mygamingassistant.myfreeapps.org`. v1 is **read-only public content** with no
Discord sign-in, which would need the client secret plus a token exchange.

| Piece | Where |
|---|---|
| Framing: SPA `frame-ancestors` admits Discord, API keeps XFO DENY | `app.yaml` `discord_activity: true` → `infra/templates/Caddyfile.docker.j2` + `platform_shared/infra/render.py` |
| SDK client id (`GET /api/discord/activity-config`) | `platform_shared/api/discord_activity_router.py`, mounted in `app/main.py` only when `DISCORD_ENABLED` + `DISCORD_APPLICATION_ID` are set |
| Detection, SDK bootstrap, connect/error screens, `openExternal`, `OutboundLink`, API URL remap | `@platform/ui/discord-activity` |
| Activity bar (Games / theme / Open in browser); the landing is the game picker | `src/components/discord/DiscordActivityShell.tsx`, `src/RootLayout.tsx` |
| Read-only switch (serve-only build OR Activity) | `src/lib/readOnly.ts` |
| URL Mappings, as data | `src/constants/discordActivity.ts` |

`@platform/ui/discord-activity` is a subpath import only. Re-exporting it from the
package index would bundle the SDK into every app.

The app knows it is inside the Activity from Discord's `frame_id` launch parameter,
which is kept in sessionStorage across reloads. Inside the Activity:

- Sign-in, account and write routes are unavailable.
- Add lineup and World Map import are hidden.
- The WoW screenshot reader is browser-only, because Turnstile can't load through
  Discord's proxy.

**Open in browser** covers the rest: Discord's `openExternalLink` opens the same
page on the real site.

### Rules when changing the frontend

- **Theme colors:** the design tokens are Tailwind theme colors (`@theme
  inline` in `src/index.css`), so token classes work with opacity and variants
  (`bg-primary/10`, `hover:bg-muted/40`) in light and dark. Use them, never
  `[hsl(var(--x))]` arbitrary values; `e2e/mocked/theme-tokens.spec.ts` guards
  it. Muted text stays plain `text-muted-foreground`: its opacity forms fall
  below 4.5:1.
- **New external origin**, i.e. a host added to `csp` in `app.yaml`: add it to
  `MGA_DISCORD_URL_MAPPINGS` **and** the Developer Portal, or list it as
  deliberately unmapped. `discordActivityMappings.test.ts` fails otherwise.
- **Outbound links:** use `OutboundLink` / `openExternal`, never a bare
  `target="_blank"`. Discord's sandbox blocks new tabs.
- **New write surface or auth-only route:** gate it on `isReadOnly()`, not
  `isServeOnly()`.
- **Load errors:** offer a retry (`LoadErrorRetry`), not "please refresh". Discord
  has no refresh button.

### Developer Portal (Activities)

Enable Activities only **after** the Entry-Point-preserving
`discord-register-commands` is deployed.

1. **Activities → Settings:**
   - Enable Activities. This auto-creates the "Launch" Entry Point command.
   - Supported Platforms: Web, iOS, Android.
   - Default orientation lock, phone and tablet: unlocked.
   - Not age-restricted.
2. **Activities → URL Mappings**, in this order. The root `/` goes LAST, because
   shorter shared prefixes must come after longer ones:

   | Prefix | Target |
   |---|---|
   | `/r2/{subdomain}` | `{subdomain}.r2.cloudflarestorage.com` |
   | `/mga-clips` | `mga-clips.myfreeapps.org` |
   | `/` | `mygamingassistant.myfreeapps.org` |

3. **Try it:**
   - Turn on Developer Mode (User Settings → App Settings → Advanced).
   - In the operator's server, launch MyGamingAssistant from the App Launcher, or
     from the rocket button in a voice call.

`e2e/mocked/discord-activity.spec.ts` covers the in-Discord flow without Discord. It uses
a same-origin host page that plays Discord's client.

## Tech Debt Policy

mode: no-growth on flagged files

A PR MAY NOT increase the LOC count of any file currently listed under
`scripts/file-size-allowlist.yml` `over_1000_loc` OR any source file already
over 500 LOC. If a PR genuinely needs to add to a flagged file, the same PR
MUST split that file (extract a sibling module + re-export from the original)
in the same commit. The CI check at `.github/workflows/file-size-check.yml`
enforces this.

Critical severity items that directly block the current feature can still be
fixed inline. Everything else filed as a tech-debt ticket in the backlog tracker and
addressed in dedicated refactor PRs.
