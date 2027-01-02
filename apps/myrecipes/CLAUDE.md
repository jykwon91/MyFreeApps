# MyRecipes -- CLAUDE.md

## Project

**MyRecipes** -- a multi-user recipe app on the MyFreeApps platform. The core
idea is **version control for cooking**: you save a recipe, then every tweak
creates a new immutable *version*. The app shows the version timeline, the
*diff* between any two versions, and *cook logs* (a rating + notes each time you
cook a version) so you can converge on your best result.

**Multi-user app:** public registration is enabled (`POST /auth/register`),
mirroring the canonical app MyBookkeeper. New accounts verify their email before
first login, and every recipe row is scoped per-user (`user_id` FK with
`ON DELETE CASCADE`).

> Note: this app was scaffolded from the shared single-user template
> (`infra/templates/scaffold`, via `python -m platform_shared.infra.new_app`)
> and then converted to multi-user — the register router was mounted and the
> seed-user path removed. See `backend/app/main.py`.

## Canonical App

**MyBookkeeper is the canonical app.** MyRecipes mirrors MBK for all Tier-1 and
Tier-2 infrastructure byte-for-byte (auth, security, Docker, Caddy, deploy
workflow) except for:
- App name, ports, and domain
- App-specific domain models (the recipe/version/ingredient/step/cook-log model)

Before adding any infrastructure feature, open the matching MBK file first.

## Stack

| Layer | Tech |
|---|---|
| Backend | FastAPI, Python 3.12, SQLAlchemy 2.0 (async), PostgreSQL 16, Alembic, Pydantic 2 |
| Auth | fastapi-users, JWT Bearer (register + login + TOTP + lockout + HIBP + Turnstile, all from platform_shared) |
| Frontend | React 19, Vite, TypeScript, Tailwind, Redux Toolkit + RTK Query, @platform/ui |
| Shared infra | `packages/shared-backend/platform_shared`, `packages/shared-frontend/@platform/ui` |

## API client

`apps/myrecipes/api-client` (`@myrecipes/api-client`) holds the recipe types and RTK
Query endpoints. The web app imports them today, and the mobile app will too. It has to
run on both, so it can't use `@platform/ui`, React Native, or browser globals; a conformance test
enforces that. Add new endpoints and API types here, not under `frontend/src`.

## Domain model (Tier 3)

```
recipe              one per user-owned recipe; soft-deleted (deleted_at)
  └─ recipe_version immutable snapshot per tweak; version_number 1..N;
                    parent_version_id = lineage; "current" = highest number
       ├─ recipe_ingredient  snapshot rows; lineage_key stable across versions
       │                     so diffs read "salt 1 tsp -> 2 tsp" as a change
       └─ recipe_step        snapshot rows; matched by position for diffs
  └─ cook_log       a cook of one version: cooked_at + rating(1-5) + notes
```

- A recipe is **private by default** (`recipe.visibility`: `private` | `public`, a `String(16)` with a CHECK
  constraint; the frontend and api-client union `RecipeVisibility` moves with those strings). The owner makes one
  public with the "Share publicly" switch (create form, edit dialog/sheet; `visibility` on `POST`/`PATCH /recipes`).
  A read returns a public recipe or the viewer's own (`recipe_repository.readable_by`): the list (so a signed-in
  viewer also sees their own private ones; anonymous sees public only), detail, versions, one version and diff. The
  version repository joins the recipe and applies the same condition itself, so a caller can't skip the check.
  A private recipe answers a non-owner with the same 404 as a missing one, so its existence never leaks.
  Cook logs are owner-only whatever the visibility. Migration 0013 set every recipe that existed to `public` so
  nothing already shared changed, except the review account's, which it set private; new ones start private. It is
  NOT safely reversible: code from before it has no visibility filter, so reverting or `alembic downgrade 0012`
  would expose every private recipe. Before rolling back, set every recipe public on purpose or keep the new code.
  The website lists and opens shared recipes; the phone lists only the signed-in user's own and shows a recipe
  (or its versions, history, diff, cook screen) only once it has loaded with `is_owner === true`, else not found
  (`recipeAccess`, `useOwnRecipeAccess`).
- A **tweak** = `POST /recipes/{id}/versions`: copies a base version forward,
  applies edits, bumps `version_number`. Carry each ingredient's `lineage_key`
  from the base so the diff engine tracks changes vs. add/remove.
- **Restore** copies an old version forward as a new latest version — history
  is never rewritten.
- The pure diff engine lives in `services/recipe/version_diff.py`.

## Port Assignments

| Service | Port |
|---|---|
| Caddy (docker) | 8100 (host) -> :80 (container) |
| Backend (uvicorn) | 8008 |
| Frontend (dev) | 5180 |

Domain: `myrecipes.myfreeapps.org`

## Commands

**Backend** (from `apps/myrecipes/backend/`):
```bash
uv sync
uv run uvicorn app.main:app --reload --reload-dir app --port 8008
uv run alembic upgrade head
uv run alembic revision -m "description"
uv run pytest
# regenerate requirements.txt after any dep change:
uv export --format requirements-txt --no-hashes --no-emit-project --output-file requirements.txt
git add pyproject.toml uv.lock requirements.txt
```

**Frontend** (from monorepo root, or `apps/myrecipes/frontend/`):
```bash
npm run dev --workspace=apps/myrecipes/frontend       # :5180 -- requires backend on :8008
npm run build --workspace=apps/myrecipes/frontend
npm run typecheck --workspace=apps/myrecipes/frontend
npm run lint --workspace=apps/myrecipes/frontend
npm test --workspace=apps/myrecipes/frontend
npm run typecheck --workspace=@myrecipes/api-client
npm run lint --workspace=@myrecipes/api-client
npm test --workspace=@myrecipes/api-client
```

## Architecture Rules

**Registration enabled.** `fastapi_users.get_register_router()` is mounted in
`main.py` with a per-IP register throttle (`check_register_rate_limit`) +
Turnstile (`require_turnstile`, a no-op when the secret is empty in dev/CI).

**Phone sign-up and password reset** are screens in the mobile app (`app/register.tsx`,
`app/forgot-password.tsx`, from `@platform/mobile/captcha`), opened from sign-in. They show the
Turnstile widget in a WebView loaded as the website's origin, so the site key and its allowed
hostname are the website's (`TURNSTILE_SITE_KEY` in `mobile/src/constants/api.ts`; override with
`EXPO_PUBLIC_TURNSTILE_SITE_KEY`, or set it to `""` against a local backend with no secret).
The reset link in the email still opens `/reset-password` on the website. react-native-webview
is a native module: rebuild the development build after pulling this change.

**Layered:** Routes -> Services -> Repositories; never import ORM/DB in route
handlers or services (services call repos). Mappers convert ORM -> Pydantic.

**Tenant isolation:** every repo query filters by `user_id`; cross-tenant
access returns 404 (no existence leak). `recipe`, `recipe_version`, and
`cook_log` carry a `user_id` FK with `ON DELETE CASCADE`.

**Enums:** `String(N)` + `CheckConstraint`, never SQLAlchemy `Enum`. Table
names singular.

**Timestamps:** `DateTime(timezone=True)` with Python + server defaults on
`created_at`/`updated_at`.

**UUIDs:** `uuid.uuid4()` Python default + `gen_random_uuid()` server default.

## Deployment

**VPS path:** `/srv/myfreeapps/apps/myrecipes`

**Required env files (must exist on the VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/myrecipes/.env` | Compose-level -- only `DB_PASSWORD` |
| `apps/myrecipes/backend/.env.docker` | App-level -- all other secrets; see `backend/.env.docker.example` |

Seed both in one shot on the VPS -- secrets are auto-generated, deploy values
stamped, and the command prints a checklist of operator-external values
(Sentry DSN, SMTP, Turnstile) to fill in. Re-run with `--check` to verify:

```bash
cd /srv/myfreeapps
PYTHONPATH=packages/shared-backend python3 -m platform_shared.infra.seed_env --app myrecipes
```

No-SSH alternative: set the `MYRECIPES_*` repo secrets (`_SENTRY_DSN`,
`_SMTP_USER`, `_SMTP_PASSWORD`, `_EMAIL_FROM_ADDRESS`, `_TURNSTILE_SECRET_KEY`,
`_MINIO_ACCESS_KEY`, `_MINIO_SECRET_KEY`, `_SEED_ADMIN_EMAIL`,
`_SEED_ADMIN_PASSWORD_HASH`) via `gh secret set`, then dispatch
the "Seed VPS env files" workflow: `gh workflow run seed-env.yml -f app=myrecipes`.

**Critical env vars:**

| Var | Required | Notes |
|---|---|---|
| `SEED_ADMIN_EMAIL` | Yes (prod) | Boot-seeded platform admin; reserved from public registration |
| `SEED_ADMIN_PASSWORD_HASH` | Yes (prod) | bcrypt hash -- generate locally with `python -c "import bcrypt, getpass; print(bcrypt.hashpw(getpass.getpass().encode(), bcrypt.gensalt()).decode())"` |
| `SECRET_KEY` | Yes | JWT signing -- `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Yes | Fernet PII key -- `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `DATABASE_URL` | Yes | Full async postgres URL (set by docker-compose) |
| `SENTRY_DSN` | Yes (prod) | Boot fails loud if missing in production |
| `EMAIL_BACKEND` + SMTP_* | Yes (prod) | Verification + reset emails; `console` only in dev/CI |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Recommended (prod) | CAPTCHA on register + forgot-password; site key is a build arg baked into the bundle |
| `DAILY_AI_CAP` / `REVIEW_USER_DAILY_CAP` | No (100 / 25) | Per-user daily cap on Claude calls (photo import, discovery search, reading a result), counted in the database; review accounts get the lower one. Both at least 1 |

**Routing:**
- Domain: `myrecipes.myfreeapps.org`
- Host Caddy proxies to docker Caddy on `127.0.0.1:8100`
- Docker Caddy owns `/api/*` -> backend proxy, SPA fallback, security headers

**Health check:** `curl http://127.0.0.1:8100/health`

## Review account (App Store review)

Apple's reviewers sign in with a throwaway non-superuser account made by the CLI on the server. It is
verified, has no 2FA, gets two neutral sample recipes (`core/review_sample_data.py`, fixed ids, so running
create again adds nothing) and the lower `REVIEW_USER_DAILY_CAP`. The sample recipes are private (the default
for a new recipe), so only the review account can read them: no other user, signed in or not, ever sees them. Every
command refuses `SEED_ADMIN_EMAIL` and any superuser, and acts only on accounts `create-review-user` made
(they have a `review_account` row), never on an ordinary user. The commands, the `review_account` table and
the daily-cap rule are the shared `platform_shared` ones (`review_user_service`, `cli.review_user_commands`,
`user_daily_cap_service`); this app supplies its user manager, sample recipes and account deletion
(`services/user/review_user_service.py`). The app declares its own `ReviewAccount` (`models/user/review_account.py`,
the `ReviewAccountMixin` shape) with its foreign key to `users.id`, and hands it to `ReviewUserSetup` and to the
cap. Run the commands from the DigitalOcean console, in `/srv/myfreeapps/apps/myrecipes`:

```bash
docker compose exec api python -m app.cli create-review-user --email <an address you control>
docker compose exec api python -m app.cli disable-review-user --email <same address>   # after approval
docker compose exec api python -m app.cli enable-review-user --email <same address>    # if it was switched off
docker compose exec api python -m app.cli delete-review-user --email <same address>    # afterwards
```

`create-review-user` asks for the password at a hidden prompt, twice (at least 12 characters, not
breached). Type it there and enter it ONLY in App Store Connect's review fields: never in chat, git, an
argument or an env var. To change it, delete the account and create it again. Five failed sign-ins
lock the account (`LOCKOUT_THRESHOLD`). Disable it once the app is approved, delete it when it is no
longer needed (this removes its recipes, versions, cook logs, sessions, error reports and daily counter).

**Daily cap.** Photo import, discovery search and reading a discovery result each spend one unit of the
user's `myrecipes:user:<id>` bucket in `daily_usage_counters` (`services/recipe/daily_cap_service.py`),
charged by the service right before the Claude call, after every check (blank query, unsafe URL, feature not
configured, undecodable photo), so a refused request spends nothing; it is not given back when Claude fails. A spent
day answers 429 with `detail: {code: "daily_cap_reached", message}`; the website and phone (`api-client`
`isDailyLimitError`) show "Today's limit is used up; it resets at midnight UTC." and keep the hourly wording for the
hourly throttle. Old counter days are pruned at startup, and
account deletion removes the user's counters (`account_deletion_service.prepare_deletion`).

## Tech Debt Policy

mode: log-only

New project. Fix only Critical severity items that directly block the current
feature. Log everything else as a tech-debt ticket in the backlog tracker.
