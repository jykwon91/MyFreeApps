# MyJobHunter — CLAUDE.md

## Project

**MyJobHunter** — a job hunt tracker with AI-powered document processing.
Core value: extract structured data from job descriptions, tailor resumes to JDs,
research companies, and track application pipelines. Part of the MyFreeApps monorepo.

## Stack

| Layer | Tech |
|---|---|
| Backend | FastAPI, Python 3.12, SQLAlchemy 2.0 (async), PostgreSQL 16, Alembic, Pydantic 2 |
| Auth | fastapi-users, JWT Bearer |
| AI | Anthropic Claude SDK (Phase 2+) |
| Research | Tavily API (Phase 2+) |
| Background jobs | Dramatiq (Phase 3+) |
| Shared infra | `packages/shared-backend/platform_shared` |

## Directory Map

```
apps/myjobhunter/
├── backend/
│   ├── alembic/               DB migrations
│   ├── app/
│   │   ├── api/               Flat route handlers (thin — delegate to services)
│   │   ├── core/              Config, auth, enums, security, screening_questions
│   │   ├── db/                Session factory + Base (re-exports from platform_shared)
│   │   ├── models/            Domain-per-directory ORM models
│   │   ├── schemas/           Domain-per-directory Pydantic schemas
│   │   ├── repositories/      Domain-per-directory data access layer
│   │   ├── services/          Domain-per-directory business logic
│   │   └── mappers/           Data transformation (model → schema)
│   └── tests/
├── docker/
├── docker-compose.yml         (prod)
└── docker-compose.dev.yml     (dev — hot reload)
```

## Data Model (16 tables)

### Profile domain
- `profiles` — 1:1 with users; resume metadata, salary prefs, locations, TOTP fields, `timezone` (IANA; the web app fills it in from the browser while empty)
- `work_history` — past roles with bullet arrays
- `education` — degrees, years, GPA
- `skills` — name + years_experience + category; UNIQUE(user_id, lower(name))
- `screening_answers` — pre-fill answers for job applications; UNIQUE(user_id, question_key)

### Company domain
- `companies` — per-user company records; UNIQUE(user_id, lower(primary_domain))
- `company_research` — 1:1 with companies; AI-synthesized research (sentiment, comp, flags)
- `research_sources` — individual web sources backing a research record

### Application domain
- `applications` — job applications; soft-delete via deleted_at; NO latest_status column
- `application_events` — event log (applied, interview, offer, etc.); dedup on email_message_id
- `people` — people saved at a company (with or without an application); LinkedIn profile unique per user; outreach `status` and `next_follow_up_on` (a day in the profile's timezone)
- `linkedin_connections` — the user's imported LinkedIn export (no email column), replaced whole on each import; matched to companies by exact `company_key` (`app/core/company_key.py`); left out of the audit log
- `documents` — cover letters, tailored resumes, etc.; soft-delete via deleted_at

### Integration domain
- `job_board_credentials` — encrypted credentials for LinkedIn, Indeed, etc.; UNIQUE(user_id, board)

### Jobs domain
- `resume_upload_jobs` — async parse job status (Dramatiq worker in Phase 3)

### System domain
- `extraction_logs` — token + cost accounting for Claude/Tavily calls
- `daily_usage_counters` — shared `platform_shared` counter: per-user (`mjh:ai:user:<id>`) and global (`mjh:ai:global`, micro-USD) daily AI quota; see `app/services/ai_usage/`. One row per bucket per day. Pruned at startup past `DAILY_USAGE_RETENTION_DAYS` (7 days), which keeps the previous day the reconciliation reads (YESTERDAY's `mjh:ai:global` row). A third bucket, `mjh:ai:reconciled`, is the once-a-day marker that makes only one process log that reconciliation. `mjh:ai:real` (micro-USD) is today's REAL AI cost, added after each Claude reply's and each Tavily search's `extraction_logs` row (`real_spend_ledger`); every reservation is refused once real spend plus its estimate would pass the caller's share of the ceiling. Who may use AI at all: `AI_FEATURES_MODE` (`off|superusers|everyone`, default `superusers`), decided only by `app/core/ai_features.py`. Per-user discovery scoring uses `mjh:ai:discovery:user:<id>` (micro-USD) and the same global bucket. The top `AI_SUPERUSER_RESERVED_DAILY_SPEND_USD` (default $5) of the ceiling is kept for superusers: any other user's reservation, interactive or discovery, stops at the ceiling minus it (`ai_quota_service._global_cap_micro_usd`, flag read from the user row in the reservation transaction), and boot fails if what's left can't fit the largest call. `AI_GLOBAL_DAILY_SPEND_USD=0` (or mode `off`) is the hard stop for every Claude path via `ai_spend_allowed`; both settings are read at startup, so recreate the api and worker containers. A charge is refunded only if no Claude call of its own kind (`AI_KIND_CONTEXT_TYPES`) ran since it was taken; the per-request `claude_call_tracker` is installed by `ClaudeCallTrackingMiddleware`, and a charge taken with no tracker is never refunded. Discovery scoring is charged a flat $0.04 per posting (`DISCOVERY_SCORE_COST_MICRO_USD`, measured p95 $0.028), default per-user budget $0.80/day (20 postings, one `discovery_score_top_n` batch). `tests/test_ai_claude_callers_guarded.py` (checker in `tests/ai_guard_checker.py`) fails a new Claude path without a dominating guard statement. The runtime backstop: every `claude_service` call takes a required `budget` (`app/services/ai_usage/ai_budget.py`), the request's `AiQuotaCharge` from `reserve` or a background job's `BackgroundAllowance` from `ai_access_service.background_allowance` (never for discovery scoring) or `reserve_discovery_posting` (the only source for it), and `ai_budget_check.check_budget` refuses a refunded charge, one for another user, one whose kind or job doesn't cover the call's context type, or any call once AI is switched off, before anything is sent. Only those services build a budget (`tests/test_ai_budget_tokens.py`). Tavily searches (company research's two advanced searches) are counted the same way (`app/services/ai_usage/tavily_spend.py`, context `tavily_search`, covered by the company-research charge): the same budget check and real-ceiling refusal run before each search is sent; from then on it is counted (`usage.credits` as Tavily reports it, else the 2-credit estimate, at `TAVILY_USD_PER_CREDIT` = $0.008, the pay-as-you-go rate, `app/core/tavily_pricing_constants.py`), including a failure that may have been billed, but not a request Tavily refused before searching (400/401/422/429/432/433/434) or one that never connected; a counted search spends its charge (no refund). `tests/test_tavily_spend.py` pins it, and fails a second module that talks to `api.tavily.com`.

## Architecture Rules

**Layered:**
- Routes → Services → Repositories; never import ORM/DB in route handlers
- One model per file, one schema per file
- Mappers convert model → schema; services orchestrate

**Enums:**
- All enums are `String(N)` + `CheckConstraint("col IN (...)")` — never SQLAlchemy Enum type
- Canonical values live in `app/core/enums.py`

**Tenant isolation:**
- Every row has `user_id FK users(id) CASCADE, indexed`
- Every query filters by `user_id` — never leak data across users
- `user_id` scoping is mandatory in all repository functions

**No latest_status column:**
- Application status is computed via lateral join on `application_events(application_id, occurred_at DESC)`
- Covering index `ix_appevent_app_occurred` exists for this query

**Soft delete:**
- Only `applications` and `documents` have `deleted_at`
- Companies use hard delete

**Timestamps:**
- `DateTime(timezone=True)` on every datetime column
- `created_at` + `updated_at` on every table (except `research_sources` which is immutable — created_at only). `application_events` carries both columns; only the two user-input columns (`interview_details`, `note`) are mutable via PATCH, and only on `interview_scheduled` / `interview_completed` events — see `app/services/application/application_service.py::update_application_event`. System-generated events (`applied`, `email_received`, kanban transitions) remain immutable.
- Python `default=lambda: datetime.now(timezone.utc)` + `server_default=func.now()`

**UUIDs:**
- `uuid.uuid4()` Python default — never `uuid-ossp` Postgres extension

## Screening Questions

`app/core/screening_questions.py` defines `ALLOWED_KEYS` and `EEOC_KEYS`.
At write time, `is_eeoc` is derived from `is_eeoc(question_key)` — never set by the caller.

## Port Offsets (Docker dev)

| App | Backend | Postgres | Caddy |
|---|---|---|---|
| MyBookkeeper | :8000 | :5432 | — |
| MyRestaurantReviews | :8001 | :5433 | :5174 |
| MyJobHunter | :8002 | :5434 | :5175 |

## Commands

**Backend** (run from `apps/myjobhunter/backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload --reload-dir app    # API on :8002
python -m app.workers.discovery_scheduler_worker  # Discovery scheduler (the only APScheduler process; no reload)
alembic upgrade head                              # Apply migrations
alembic revision -m "description"                # New migration
pytest                                            # Run all tests
```

**Backend dependency management** (run from `apps/myjobhunter/backend/`):

The source of truth is `pyproject.toml` (top-level deps) locked into `uv.lock` (full transitive closure). `requirements.txt` is a machine-generated compatibility export consumed by Docker/CI/deploy scripts — never hand-edit it.

```bash
# First-time setup (creates backend/.venv from the lockfile)
uv sync

# Add / remove / bump a dependency
uv add <pkg>                          # adds to pyproject.toml and uv.lock
uv remove <pkg>                       # removes from pyproject.toml and uv.lock
uv lock --upgrade-package <pkg>       # bump a single pinned dep

# Regenerate requirements.txt after any dep change
uv export --format requirements-txt --no-hashes --no-emit-project \
  --output-file requirements.txt

# Commit all three files together
git add pyproject.toml uv.lock requirements.txt

# Verify the lockfile is consistent (runs in CI too)
uv lock --check
```

## Testing

- `pytest` with `asyncio_mode = auto`
- `conftest.py` provides: `db`, `client`, `user_factory`, `as_user`
- The `db` fixture empties every table after each test (mirrors MBK): route handlers,
  services and `user_factory` all commit, so a rollback alone cannot isolate tests
- CI runs `pytest tests` once per shard (`MJH_TEST_SHARD`); `tests/ci_shards.py` assigns files,
  and every unlisted file runs in the catch-all `fast` shard — new test files need no CI edit.
  `tests/test_ci_shards.py` fails if the workflow and the shard map drift apart
- Tenant isolation tests in `test_tenant_isolation.py`

## Deployment

**VPS path:** `/srv/myfreeapps/apps/myjobhunter`

**Required env files (must exist on VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/myjobhunter/.env` | Compose-level — only `DB_PASSWORD` |
| `apps/myjobhunter/backend/.env.docker` | App-level — all other secrets; see `backend/.env.docker.example` |

**First-time setup** (new VPS only). Seed both files in one shot from `/srv/myfreeapps`. Secrets
(SECRET_KEY, ENCRYPTION_KEY, DB_PASSWORD) are generated, FRONTEND_URL and CORS_ORIGINS are stamped
with the myfreeapps.org domain, and the shared SMTP login is copied from MyBookkeeper:
```bash
cd /srv/myfreeapps
PYTHONPATH=packages/shared-backend python3 -m platform_shared.infra.seed_env --app myjobhunter \
    --copy-from mybookkeeper --copy-keys SMTP_USER,SMTP_PASSWORD,EMAIL_FROM_ADDRESS
```
It prints the values still blank. Fill them in `apps/myjobhunter/backend/.env.docker`: the required
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TURNSTILE_SECRET_KEY, TURNSTILE_SITE_KEY, SENTRY_DSN and
ANTHROPIC_API_KEY, and optionally TAVILY_API_KEY. Then re-run with `--check`, which also catches a
blank SMTP host or a non-ASCII SMTP login before the boot guard does.

No-SSH alternative: set the `MYJOBHUNTER_*` repo secrets (Sentry, SMTP, Turnstile secret, MinIO,
Anthropic, seed admin) and the `MYJOBHUNTER_VITE_TURNSTILE_SITE_KEY` repo variable, then dispatch
the "Seed VPS env files" workflow: `gh workflow run seed-env.yml -f app=myjobhunter`. The Google
OAuth and Tavily values still go in by hand.

**Day-to-day deploys:** Merge a PR that passed CI (a direct push to main is not deployed) — GitHub Actions deploys automatically.

**Routing:**
- Domain: `myjobhunter.myfreeapps.org`
- Host Caddy (TLS termination at `/etc/caddy/Caddyfile`) proxies to docker Caddy on `127.0.0.1:8092`
- Docker Caddy (baked into caddy image) owns routing, security headers, CSP, SPA fallback, and `/api/*` → backend proxy

**Health check:**
```bash
curl http://127.0.0.1:8092/health    # from VPS (bypasses host Caddy)
curl https://myjobhunter.myfreeapps.org/health  # public
```

**Backups and restore:** the database and the uploaded resumes/documents, daily, by the shared
scripts in `infra/backup/` (setup, checks and restore commands: `infra/backup/README.md`). The server
has to be set up once; the daily `Backup check` workflow opens an issue if it hasn't been or a backup is bad.
```bash
# On VPS, from /srv/myfreeapps:
sudo systemctl start myfreeapps-backup@myjobhunter            # back up now
sudo bash infra/backup/restore.sh myjobhunter drill           # prove the newest dump restores
```

**When to SSH into the server:**
- First-time env file setup (`seed_env`, unless you use the workflow)
- Restore from backup
- Check logs: `docker compose -f apps/myjobhunter/docker-compose.yml logs api --tail=50`
- Debug production issues

## Phase 1 Scope

**Implemented:** models, migrations, auth endpoints, 6 smoke read endpoints, tests, Docker, CI, HIBP password-breach check at registration / reset (`platform_shared.services.hibp_service`, fail-open on outage), TOTP 2FA enrollment + login challenge + disable + status (`backend/app/api/totp.py`, frontend `@platform/ui/components/auth/TwoFactorSetup`)
**Phase 2:** Full CRUD for all domains, file upload, resume parse trigger
**Phase 3:** Dramatiq workers, Gmail OAuth, Chrome extension integration
**Phase 4:** Tavily company research, Claude JD parsing, cover letter generation

## Phone app

- **Phone password reset** is a screen in the mobile app (`mobile/app/forgot-password.tsx`, the shared
  `ForgotPasswordScreen` from `@platform/mobile/captcha`, mirroring MyBookkeeper), opened from sign-in's
  "Forgot your password?". The backend gates `POST /auth/forgot-password` with `require_turnstile`, so the screen
  shows the Turnstile widget in a WebView loaded as the website's origin; the site key and its allowed hostname are
  the website's (`TURNSTILE_SITE_KEY` in `mobile/src/constants/api.ts`; override with
  `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, or set it to `""` against a local backend with no secret). The reset link in the
  email still opens `/reset-password` on the website. MyJobHunter is invite-only, so there is no phone sign-up: the
  sign-in screen says so (`registration="invite_only"`) and `/register` stays off the phone in `mobile/screen-map.yaml`.
  react-native-webview is a native module: rebuild the development build after pulling this change.

## Parity rule

MJH mirrors MBK by default. MBK is the canonical, battle-tested
implementation; every MJH structural divergence is presumed to be a bug
until justified.

Before adding any of the following to MJH, **open the matching MBK file
and copy its pattern**:

- Settings classes / fields in `backend/app/core/config.py`
- Lifespan steps in `backend/app/main.py` (Sentry init, Turnstile boot
  guard, audit listeners, bucket initialisation, request-logging middleware,
  `/version` + `/health` deploy-verification surfaces)
- Env contract in `backend/.env.docker.example` — variables that must
  exist in prod
- Site-address syntax, header blocks, route ordering, and cache-control
  policy in `docker/Caddyfile.docker` (`@no_cache_html` + `@hashed_assets`
  — missing this on MBK in 2026-05-01 caused a stale-bundle outage)
- Service definitions in `docker-compose.yml` (apart from the per-app
  name and port — see "Port Offsets" above)
- Deploy-workflow steps in `.github/workflows/deploy-myjobhunter.yml`
  (env-file preflight, host-Caddyfile sync, frontend bundle freshness
  tripwire)
- Theme bootstrap script in `frontend/index.html`, AppShell layout in
  `frontend/src/RootLayout.tsx`, semantic page wrappers in
  `frontend/src/pages/*.tsx` (`<div className="p-4 sm:p-8 space-y-6 ...">`; AppShell
  owns the page's single `<main>`)

**Divergence requires explicit justification.** Acceptable divergences:

- The plural `users` table name (would require a migration; doesn't
  warrant the disruption — documented in `apps/myjobhunter/backend/app/models/user/user.py`).
- Port assignments (8002 / 8092 / 5174 vs MBK's 8000 / 8094) — by design.
- Tighter CSP than MBK — MJH has fewer third-party integrations on the
  page (no Plaid, no PostHog yet, no shared-storage subdomain). Widen
  here when those land.
- Tracing fewer routes than MBK (no `documents/`, `transactions/` etc.)
  — MJH is earlier in its lifecycle.
- `email_backend: EmailBackend = "console"` default — appropriate while SMTP isn't
  wired on the VPS. Operator flips to `smtp` in `.env.docker` when ready.
- `restart: unless-stopped` (MJH) vs `restart: always` (MBK) — MJH's
  choice is arguably better; both are valid.

Anything NOT on the divergence list, presume MBK is right and copy.

## Known Follow-ups

- GIN indexes on JSONB columns (add when actual query predicates exist)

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
