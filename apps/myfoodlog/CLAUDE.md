# MyFoodLog -- CLAUDE.md

## Project

**MyFoodLog** -- single-user, self-hosted app on the MyFreeApps platform.

**Single-user app:** There is NO `/register` route. The operator account is seeded at
boot time from `SEED_USER_EMAIL` + `SEED_USER_PASSWORD_HASH` env vars. Production boot
fails loudly if those vars are missing.

## Canonical App

**MyBookkeeper is the canonical app.** MyFoodLog mirrors MBK for all Tier-1
and Tier-2 infrastructure byte-for-byte (auth, security, Docker, Caddy, deploy workflow)
except for:
- App name, ports, and domain
- Single-user design (no /register route, seed user from env)
- App-specific domain models

Before adding any infrastructure feature, open the matching MBK file first.

## Stack

| Layer | Tech |
|---|---|
| Backend | FastAPI, Python 3.12, SQLAlchemy 2.0 (async), PostgreSQL 16, Alembic, Pydantic 2 |
| Auth | fastapi-users, JWT Bearer |
| Frontend | React 19, Vite, TypeScript, Tailwind, @platform/ui |
| Shared infra | `packages/shared-backend/platform_shared`, `packages/shared-frontend/@platform/ui` |

`apps/myfoodlog/api-client` (`@myfoodlog/api-client`, an npm workspace) holds the phone and web code's API types and endpoints: so far the dish extraction (`extractDishes`, its request and response types, the `extractionErrorCodeOf` reader of the failure code).

## Directory Map

```
apps/myfoodlog/
|-- backend/
|   |-- alembic/               DB migrations
|   |-- app/
|   |   |-- api/               Flat route handlers (thin -- delegate to services)
|   |   |-- cli/               CLI entrypoint -- python -m app.cli <command>
|   |   |-- core/              Config, auth, security, permissions
|   |   |-- db/                Session factory + Base (re-exports from platform_shared)
|   |   |-- models/            Domain-per-directory ORM models
|   |   |-- schemas/           Domain-per-directory Pydantic schemas
|   |   `-- services/          Business logic services
|   `-- tests/
|-- docker/
|-- docker-compose.yml
`-- CLAUDE.md
```

## Port Assignments

| Service | Port |
|---|---|
| Caddy (docker) | 8108 (host) -> :80 (container) |
| Backend (uvicorn) | 8014 |
| Frontend (dev) | 5190 |
| Frontend (mocked Playwright) | 5191 |
| PostgreSQL (dev) | see docker-compose.yml |

Domain: `myfoodlog.myfreeapps.org`

## Commands

**Backend** (from `apps/myfoodlog/backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload --reload-dir app --port 8014
alembic upgrade head
alembic revision -m "description"
pytest
```

**Backend dependency management**:
```bash
uv sync                                                # first-time setup
uv add <pkg>                                           # add dep
uv export --format requirements-txt --no-hashes \
  --no-emit-project --output-file requirements.txt    # regenerate after dep changes
git add pyproject.toml uv.lock requirements.txt
```

**Frontend** (from `apps/myfoodlog/frontend/`):
```bash
npm run dev       # Dev server on :5190 -- requires backend on :8014
npm run build     # TypeScript check + Vite build
npm run typecheck
npm run lint
npm test
npm run typecheck:e2e
CI=1 npx playwright test -c playwright.layout.config.ts   # mocked suite, no backend
```

**Mocked E2E (no backend)**: specs in `frontend/e2e/mocked/*-mock.spec.ts` answer every API call
with `page.route()`. They run against a Vite server on :5191 (the dev port + 1);
`PW_PORT=<port>` overrides it. Every spec imports `test`/`expect` from
`@platform/ui/test-support/crashGuard` (CI enforces it). Shared stubs and constants (`stubSignedInShell`,
`stubLogin`, `routeControls`, `constants/*`) live in `@platform/ui/test-support/`. `new_app` refuses
ports another app already uses, including this mocked port. The `web-scaffold` job in
`ci-shared-frontend.yml` runs this suite against a freshly generated app.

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
- Routes -> Services -> Repositories; never import ORM/DB in route handlers
- One model per file, one schema per file

**Enums:**
- App domain enums are `String(N)` + `CheckConstraint("col IN (...)")` -- never SQLAlchemy Enum type
- Exception: the platform `user.role` column uses the postgres `user_role` ENUM
  (the shared User model binds `SAEnum(Role, name="user_role")`); migration `0001`
  creates the type. Don't model `user.role` as `String` -- that mismatches the model
  and the app fails the first auth INSERT with `type "user_role" does not exist`.
- Table names are singular (`user`, etc.). Multi-user apps that mount the register
  router use the plural `users` (matches MyBookkeeper + MyJobHunter + the shared
  register test factory's raw SQL); rename the table when converting to multi-user.

**Timestamps:**
- `DateTime(timezone=True)` on every datetime column
- `created_at` + `updated_at` with both Python and server defaults

**UUIDs:**
- `uuid.uuid4()` Python default -- never `uuid-ossp` Postgres extension

## Phone app

`apps/myfoodlog/mobile` (Expo, `@platform/mobile`): sign-in and forgot-password, then three tabs (Now,
Places, More). `apps/myfoodlog/mobile/screen-map.yaml` maps the website routes to them; the Places tab and a
place's page are phone-only. The API types and endpoints are in `apps/myfoodlog/api-client`, shared by both.

- **Now** has Log a visit, what is still on the phone (with Try again and Delete once the server has refused it) and
  the latest visits. **Log a visit** (`app/(app)/log-visit.tsx`) takes a place, how it was, dishes, photos, notes and
  would-return, and saves at once on the phone; it needs no signal.
- **Places** lists places (All / Go back / Skip) and searches dishes, notes and place names (`GET /search`). A
  place's page (`app/(app)/place/[id].tsx`) holds its lists and visits.
- **More** holds sign out, Export my data (the share sheet) and Delete account (its own screen). Both sign out and
  delete clear what is waiting on the phone, and say how many items that is first.

**Offline outbox.** A saved visit is rows in the shared outbox (`@platform/core/outbox`, SQLite on the phone): a
place (only when new), the visit, then each dish and photo, each waiting for the row before it (`depends_on`). Server
ids are made by the server, so a dish or photo row carries a recipe (the place ref and the visit's fields) and
re-posts the place and visit, which the API answers idempotently on `client_id`, to learn the ids it needs. Deleting
a row deletes the rows that wait for it. A photo is re-encoded on the phone (a JPEG with no metadata, so `taken_at`
is null for a library photo), moved to `Paths.document/food-log-photos/<client_id>.jpg` and deleted once uploaded or
discarded. A text field is stripped of control characters before it is queued, because the API refuses them and a
refused row can never be sent. On the first successful open of a launch, held photos no row (of any account) refers to, and a week old, are deleted (a crash or
force-quit mid-form leaves them); a store that won't open, or whose rows can't be read, sweeps nothing. A second visit at a place still waiting to be sent reuses that place's row (it is not added again, and a failed save removes only the rows that save added). The outbox engine itself (`useOutboxEngine`) is shared with MyQuickList; `useOutboxState` is
only what MyFoodLog saves, retries and deletes on top of it.

**Location.** When-In-Use only, asked at the first Find places tap, after the app's own explanation. The exact fix
goes only to `GET /places/nearby` for that one request (the backend rounds it, and the lookups are RTK mutations so
nothing is cached under the coordinates). The phone keeps no copy. A place typed in has no position (null lat/lng, which the API allows for a manual place):
the fix is for the one lookup only. Find places gives up on a fix after 10 s.

## Food log API

All routes need the signed-in user and answer 404 (never 403) for another user's row. Every offline-created
row has `UNIQUE(user_id, client_id)` and an idempotent create (201 new, 200 replay, the first row unchanged). A create for a place, visit, dish or photo the owner has since
deleted is `410` with `detail.code = "record_deleted"`: the `client_id` of a record deleted on its own is kept in
`deleted_record` (ids only, no content; cascades with the user, not exported) so a stale offline write can't bring it back.

| Route | Purpose |
|---|---|
| `POST/GET /places`, `GET/PATCH/DELETE /places/{id}` | Places; `?list_state=go_back\|skip` is the go-back / skip list. A place is unique per user by `client_id` and by OpenStreetMap element. A place typed in by the owner (`manual`) is stored with its coordinates rounded to 4 decimals (about 11 m), since it is usually saved where the phone stands; an OpenStreetMap place keeps its element's position |
| `POST /places/{id}/merge` | Moves the visits to `into_place_id`, removes the place, keeps a `place_merge` row (id, `client_id` and OpenStreetMap element of the old place) so a delayed write for it lands on the survivor, and a delayed edit or delete of the old id is a 404. Both places are locked `FOR UPDATE` in id order, and a visit create takes `FOR KEY SHARE` on its place first, so a visit saved during a merge ends on the survivor and is never cascaded away |
| `GET /places/nearby`, `GET /places/search` | OpenStreetMap lookups (Overpass, Nominatim) through the backend: signed-in, capped by the `places` daily bucket, Nominatim spaced so the whole app (2 workers) stays at 1 request/s, a failed lookup refunds its daily unit, coordinates rounded to 3 decimals, no user id sent, generic User-Agent, results mapped to our place shape, nothing saved. Only error codes are logged (the httpx request log is filtered for these hosts) |
| `POST/GET /visits`, `GET/PATCH/DELETE /visits/{id}` | `GET /visits` returns each visit as a card: the visit plus `place_name`, `dishes` and `media` (signed thumbnail URLs), loaded for the whole page in three queries, so a list needs no request per visit. A visit stores the confirmed place and the times, never the device's position. Setting `would_return` sets the place's list state (true: go_back, false: skip) |
| `POST/GET /dishes`, `PATCH/DELETE /dishes/{id}` | Dishes of a visit (`source` is `manual` here; `extracted` is for the voice-memo extractor's dishes once the owner confirms them) |
| `POST /visits/extract-dishes` | Reads dishes out of a voice transcript with Claude Haiku (`claude-haiku-5-5`, the shared `ExtractionService`): `{transcript (1-4000 characters, no control characters but line breaks and tabs), place_name?}` in, `{dishes (at most 20: name, reaction loved\|fine\|skip\|null, order_again bool\|null), would_return, notes}` out. The transcript reaches Claude only as a JSON-escaped field of the user message, and the system prompt treats it strictly as data; the reply is cleaned and typed field by field (control and zero-width characters dropped, names and notes cut, an unknown reaction becomes null, an entry that is not a dish is dropped) and refused only when it has no `dishes` list. Nothing is saved: no table holds a transcript or a reply (so `export_coverage` has nothing to add), and the route never touches dishes or visits; the phone confirms suggestions through `POST /dishes`. It is charged to the `extract` daily bucket (committed before the call) and to a per-user rate limit (20 per 10 minutes, per process). The unit is given back only when Anthropic did not bill the call (no key, held back by the shared throttle before sending, or an error status); an unreadable or cut-off reply and a timeout or dropped connection stay charged, so retrying a bad reply is not free. Failures carry a stable `detail.code`: `daily_cap_reached` and `extraction_rate_limited` are `429`; `extraction_unavailable`, `extraction_not_configured` (no key, or Anthropic rejected the key, billing, the model id or our request, which is a configuration fault logged at ERROR since the transcript was validated first) and `extraction_bad_reply` (not JSON, cut off, wrong shape) are `503`. The phone retries `extraction_rate_limited` and `extraction_unavailable` and offers a manual retry or typing for `extraction_bad_reply`. Anthropic's `error.type` and status are logged with the code, plus token counts on success; the transcript, the place name and the reply are never logged (the shared `ExtractionService` holds the `anthropic` logger at WARNING, because the SDK logs request bodies at DEBUG). Extracted names and notes are untrusted model output: a screen shows them as plain text, never as a clickable link or markup |
| `POST/GET /visits/{id}/media`, `DELETE /media/{id}` | Photos: the server decodes and re-encodes (no EXIF, no GPS), writes ~1600 px and ~400 px sizes under `food-log/<user id>/`, row `pending` then `ready`; reads return 15-minute signed URLs. Up to 10 MiB and 50 megapixels (a 48 MP phone photo fits; over that is `413`), one photo processed at a time per process, on a thread |
| `GET /search?q=&reaction=` | tsvector (`english`, so word forms match) over dish names, visit notes and place names, as a `UNION` of three GIN-backed branches; a hit is a dish with its visit and place, or, for a visit with no dish, the visit alone (`dish_id` null) |

**Daily caps.** `daily_usage_counters` buckets `myfoodlog:user:<id>:places` and `:extract` (`DAILY_PLACES_CAP`,
`DAILY_EXTRACT_CAP`; review accounts get `REVIEW_USER_DAILY_PLACES_CAP` / `REVIEW_USER_DAILY_EXTRACT_CAP`).
The `extract` bucket is charged by `POST /visits/extract-dishes`.

**Photo sweep.** `media_sweep_service` removes `pending` photo rows older than 24 hours and objects under
`food-log/` that no row names. Every API process runs it once at boot and then daily (skipped when
`MINIO_SKIP_STARTUP_CHECK` is set); `python -m app.cli sweep-media` runs it once.

**Review account.** `python -m app.cli create-review-user --email <address>` (and disable, enable, delete):
the shared `ReviewUserService`, seeding one sample place, visit and dish.

`GET /users/me/export` is the JSON of the profile, places, visits, dishes, place merges and the photo list;
`?format=zip` is a streamed zip of `export.json`, every finished photo in both sizes and `export-manifest.json`
(a photo that can't be read, or comes after the 10-minute budget, is left out and listed there, `complete: false`; at most 2 zip exports run at once per process, the next gets `429` with `Retry-After`; the website downloads the zip,
the phone still downloads the JSON). Which user-owned tables it carries, and why each other one stays out,
is `app/core/export_coverage.py`; `tests/test_account_export_coverage.py` fails for a table with a foreign
key to `user` (directly or through another table) that is in neither list. Account deletion: every foreign
key cascades (`tests/test_account_deletion_guards.py`); `account_service.prepare_deletion` also deletes the
daily counters and removes every stored photo file once the deletion commits.

**Native shell.** The phone binary carries these native modules, so JavaScript can use them over the air
without a new store build: expo-location and expo-task-manager (when-in-use and Always purpose strings;
iOS and Android background location off), expo-notifications (local only), expo-speech-recognition
(microphone and speech strings), expo-image-picker and expo-camera (camera, photos), expo-image-manipulator,
expo-file-system, expo-secure-store, expo-sqlite, expo-local-authentication, expo-haptics, expo-web-browser,
expo-store-review, react-native-maps (Apple Maps on iOS), react-native-keyboard-controller, expo-updates.
Every permission string is in `mobile/app.json` and says what the app does with the permission. The
microphone string comes from the expo-speech-recognition plugin: expo-camera and expo-image-picker set the
same text, because either one with `microphonePermission: false` removes the key. `mobile/fingerprint.config.js`
hashes `mobile/targets/` (native extension targets) into the native fingerprint once that folder exists, so a
change there needs a new binary. A new native module, plugin option or permission string changes the
fingerprint: ship it with a store build, never over the air.

**Finish this visit and voice.** `app/(app)/finish-visit.tsx` adds to a visit already saved: dishes (typed or spoken),
notes and Would you go back?. It opens from a tapped reminder or from "Add dishes or notes" on a visit on Now, and finds
the visit among the latest by its own `client_id` (a visit still waiting to sync isn't there yet). A voice memo
(`useDishVoice`, `VoiceMemo`) shows the words as they are heard, stops by itself at 60 s, and on Done sends only the
transcript and the place name to `POST /visits/extract-dishes`. What comes back is added to the form as editable
suggestions: nothing is saved until Save (`PATCH /visits/{id}` for notes and would-return, `POST /dishes` per dish). Offline,
or when the server can't extract, the words go into Notes instead. The request, response and error-code types and the
`extractDishes` endpoint are the backend PR's (`dishExtractionApi`, `extractionErrorCodeOf`), copied unchanged so the later
rebase is clean: `extractFailureMessage` routes on the code (`daily_cap_reached` "used up", `extraction_rate_limited`
"wait a few minutes", anything else "couldn't pick out the dishes"). The server's `would_return` is a reaction, answered on the
form as: loved is yes, skip is no, fine leaves Would you go back? unanswered for the owner to choose (`wouldReturnOf`).
Never a guess.

**Speech and privacy.** A voice memo's audio never leaves the phone and is never kept; the words are never logged or
stored beyond the form. Recognition is on-device everywhere: `dishRecognitionOptions` is the only place that builds the
recognizer's options and takes `requiresOnDeviceRecognition` from `REQUIRES_ON_DEVICE_RECOGNITION` (`constants/voice.ts`),
and `ExpoSpeechRecognitionModule.start` has one call site (`useDishVoice`); `__tests__/dishVoice.test.tsx` fails if either
changes. A phone that can't recognize on the device gets no voice button, never a network fallback. The
`speechRecognitionPermission` string is frozen in the binary, so it says what is true: the iPhone does it on the phone
itself and the audio never leaves it.

**Reminders (the nudge).** Logging a visit sets ONE reminder (`services/nudge`): on an iPhone with Always location, a
150 m geofence round the restaurant (its record's position, never the phone's) whose exit schedules a local notification
at least 10 minutes after leaving and 45 after logging, once per visit, none from 22:00 to 08:00 (held until 08:00);
without Always, a position for the place, or on Android, a timed notification 90 minutes after logging. That timed
notification is also set whenever a geofence is, as a backstop (a geofence is lost to a restart or a force-quit, and Always
can be taken away); an exit replaces it with one timed from leaving, worked out then so quiet hours are the phone's current
zone, and a backstop that has already gone off is the visit's one reminder. A new visit
replaces the last reminder, so at most one geofence exists; it is removed on exit, after 12 hours, when the visit is
finished or opened, when reminders are turned off, and whenever the signed-in account goes
(`useClearReminderWhenAccountLeft`: sign-out, an expired session, deletion, another account), not only from the Sign out
button. Changes to the reminder run one at a time, so two quick saves never schedule two notifications. The lock-screen text never names
the restaurant. When-In-Use is asked at Find places; notifications and Always are asked once, after the first confirmed
visit, behind an in-app explanation, the Always part only at the first visit that has a saved position (a visit typed in by hand
asks for notifications alone and doesn't use up the Always question); turning the setting off and on asks again. The phone keeps only the visit's id and
times (secure store, readable after first unlock so the background task works with the phone locked), never a position. `useNudgeSetting` (More) turns reminders off; a place's own switch
(`never_nudge`) is on its page and on Finish this visit. `services/nudge/nudgeTask.ts` defines the geofence task and is
imported first by the app's entry file `mobile/index.js` (`package.json` `main`, then `expo-router/entry`), so it is
defined when the JavaScript loads and a background launch finds it.

**iOS first.** Android has no background location (`isAndroidBackgroundLocationEnabled` is false), so a
geofence nudge works on iOS only (Android gets the timed reminder). The Places tab has a List and Map switch on iOS:
`react-native-maps` uses Apple Maps there, with a pin per saved place that has a position (green go back, red skip, grey
neither; a tap opens the place) and a one-shot Center on me that reads the position once under the existing When-In-Use
permission and keeps nothing. Android would need a Google Maps API key, so it has the list only (`isMapAvailable`). The
unneeded `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` permissions that expo-file-system adds are removed through
`android.blockedPermissions` in `mobile/app.json`.

The phone release workflows (`mobile_release: true`) work as MyQuickList's: see `apps/myquicklist/CLAUDE.md`
("Phone releases") for the operator setup. The EAS project is linked in `app.json`; the store build needs
`submit.production.ios.ascAppId` in `eas.json` once the app exists in App Store Connect.

## Deployment

Deploys are manual only (`automated_deploy: false`, `backup: false` in `app.yaml`) until the server
side is set up; flip both, re-render, and drop the app from the opt-out lists in
`test_conformance_deploy_gate.py` and `test_infra_backup_conformance.py` when it first deploys.

**VPS path:** `/srv/myfreeapps/apps/myfoodlog`

**Required env files (must exist on VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/myfoodlog/.env` | Compose-level -- only `DB_PASSWORD` |
| `apps/myfoodlog/backend/.env.docker` | App-level -- all other secrets; see `backend/.env.docker.example` |

Seed both in one shot on the VPS -- secrets are auto-generated, deploy values
stamped, and the command prints a checklist of operator-external values
(Sentry DSN, SMTP, Turnstile) to fill in. Re-run with `--check` to verify:

```bash
cd /srv/myfreeapps
PYTHONPATH=packages/shared-backend python3 -m platform_shared.infra.seed_env --app myfoodlog
```

No-SSH alternative: set the per-app repo secrets (slug uppercased +
`_SENTRY_DSN`, `_SMTP_USER`, `_SMTP_PASSWORD`, `_EMAIL_FROM_ADDRESS`,
`_TURNSTILE_SECRET_KEY`, `_MINIO_ACCESS_KEY`, `_MINIO_SECRET_KEY`, single-user
apps also `_SEED_USER_EMAIL` + `_SEED_USER_PASSWORD_HASH`) via `gh secret set`,
then dispatch the "Seed VPS env files" workflow:
`gh workflow run seed-env.yml -f app=myfoodlog`.

**Critical env vars:**

| Var | Required | Notes |
|---|---|---|
| `SEED_USER_EMAIL` | Yes (prod) | Operator login email |
| `SEED_USER_PASSWORD_HASH` | Yes (prod) | bcrypt hash -- generate with `python -c "from passlib.hash import bcrypt; print(bcrypt.hash('yourpassword'))"` |
| `SECRET_KEY` | Yes | JWT signing key -- generate with `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Yes | Fernet key for PII -- generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `DATABASE_URL` | Yes | Full async postgres URL |
| `ANTHROPIC_API_KEY` | Yes (prod) | Claude API key for dish extraction (`sk-ant-api...`); production refuses to boot without it (`anthropic_required=True`) |
| `TURNSTILE_SECRET_KEY` | Yes (prod) | /forgot-password is behind Turnstile and the boot guard refuses to start in production without it (empty only in dev/test) |

The phone's `TURNSTILE_SITE_KEY` default (`mobile/src/constants/api.ts`) is MyQuickList's widget key for now, so the
backend would then need MyQuickList's secret. MyFoodLog needs a Turnstile widget of its own (new site key in
`api.ts` and `MYFOODLOG_VITE_TURNSTILE_SITE_KEY`, new secret in `.env.docker`) before it first deploys.

**Routing:**
- Domain: `myfoodlog.myfreeapps.org`
- Host Caddy proxies to docker Caddy on `127.0.0.1:8108`
- Docker Caddy owns `/api/*` -> backend proxy, SPA fallback, security headers

**Health check:**
```bash
curl http://127.0.0.1:8108/health
```

## Tech Debt Policy

mode: log-only

New project. Fix only Critical severity items that directly block the current
feature. Log everything else as a tech-debt ticket in the backlog tracker.
