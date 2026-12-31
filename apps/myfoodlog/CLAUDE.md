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
Places, More). Now and Places show empty states. More holds sign out, Export my data (the share sheet)
and Delete account (its own screen); `apps/myfoodlog/mobile/screen-map.yaml` maps the website routes to
them.

`GET /users/me/export` carries the profile. Which user-owned tables it carries, and why each other one
stays out, is `app/core/export_coverage.py`; `tests/test_account_export_coverage.py` fails for a table
with a foreign key to `user` that is in neither list. Account deletion needs no app code: every such
foreign key cascades, which `tests/test_account_deletion_guards.py` keeps true.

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

**Speech and privacy.** The app's rule is that a voice memo's audio never leaves the phone. The
`speechRecognitionPermission` string is frozen in the binary and is worded accordingly (on the iPhone when it
can, otherwise Apple's speech service; MyFoodLog never receives the audio), but the plugin does not enforce
on-device recognition: that is a per-call option. The voice feature must pass `requiresOnDeviceRecognition: true`
from one constant, with a test that fails if a call site omits it.

**iOS first.** Android has no background location (`isAndroidBackgroundLocationEnabled` is false), so a
geofence nudge works on iOS only. `react-native-maps` uses Apple Maps on iOS; Android would need a Google Maps
API key, so any map view is guarded by platform and Android renders a list-only fallback (the Places tab is a
placeholder until then). The unneeded `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` permissions that
expo-file-system adds are removed through `android.blockedPermissions` in `mobile/app.json`.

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
