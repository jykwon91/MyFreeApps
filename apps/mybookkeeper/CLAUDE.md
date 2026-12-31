<!-- BEGIN GLOBAL PREFERENCES -->
## Global Software Engineering Preferences

### Code Quality
- Prefer simple, minimal solutions. Avoid over-engineering.
- Don't add abstractions, helpers, or utilities unless clearly necessary.
- Don't add comments unless the logic is non-obvious.
- Prefer editing existing code over creating new files.
- Write code for readability and maintainability first — optimise for the next developer reading it, not for cleverness.
- Never use hacks or workarounds — always prefer the cleaner, more elegant, and robust approach even if it takes more effort upfront.
- Don't duplicate code — extract repeated logic into a shared function or module rather than copying it.
- Always remove unused code, files, directories, imports, type exports, and stale references when making changes — don't leave dead code or orphaned references behind.

### Typing & Structure
- Always use strict typing. Avoid `any`, implicit types, or loose type definitions.
- Define one type, model, or interface per file — never group multiple type definitions in a single file.
- Keep types, constants, and configuration in dedicated directories — never define them inline in component, route, or service files.
- Separate configuration from code — keep environment-specific values, constants, and magic numbers in dedicated config or constants files, not inline.

### Architecture
- Modularize code by responsibility — each module, file, or function should have a single, well-defined purpose.
- Structure projects logically — group files by feature or domain, not by file type, so related code lives together.
- Prefer pure functions — functions with no side effects and deterministic output — unless state or side effects are required.
- Follow layered architecture — route/controller handlers should be thin wrappers that delegate to services; services contain business logic; repositories or data-access modules handle all database operations.
- Never import database or ORM primitives in route handlers or service files — all data access must go through repository functions. If a repository function doesn't exist for the query you need, create it first. Violations of layered architecture are bugs, not tech debt to address later.
- Extract data mapping and conversion logic into dedicated mapper modules — services orchestrate (load, decide, persist), mappers convert (raw data → model). Never duplicate model construction logic across multiple files.
- All imports belong at the top of the file — never inside functions or methods. If a circular import occurs, fix the architecture (break the cycle by restructuring modules), don't hide it with a lazy import.
- Before writing a custom solution, research whether a well-supported, well-maintained library already solves the problem. Suggest it as an option if it fits the exact requirement and doesn't significantly increase project overhead.

### Testing
- Always include tests in the same commit as the code change — never commit logic without corresponding tests, then add tests as a follow-up. Tests are part of the deliverable, not a separate step.
- E2E tests are regression contracts — when a test fails, the code is broken, not the test. Fix the code to make the test pass. Never change a test just to satisfy broken code. Only update tests when feature requirements explicitly change.
- Always include E2E layout tests when adding new pages or modifying page layouts.
- Always write E2E tests that exercise real user flows end-to-end — create test data via API or UI, perform the action being tested, verify the outcome in the UI and database state, then clean up test data. Never write E2E tests that only check if elements are visible or rendered — those are layout tests, not behavioral tests.
- Always write E2E tests that verify skeleton loading states match the loaded page structure — same sections, same grid columns, same element count.
- For any uniqueness constraint, deduplication logic, or entity-matching rule: enumerate and test all composite key combinations before implementation — same entity from same source, same entity from different sources, different entities sharing partial keys (e.g., same EIN but different documents). Never assume the obvious case is the only case.

### Security
- Never hardcode secrets or API keys in source files — always use environment variables. Committing `.env` files with dev/dummy values is acceptable.
- Always validate field names against an explicit allowlist before applying dynamic updates (`setattr`, spread operators, etc.).
- Minimum password length is 12 characters (bumped from 8 on 2026-04-23 per OWASP/NIST guidance).
- Compromised-password check via HIBP k-anonymity range API (`backend/app/services/user/hibp_service.py`) runs at registration and password reset; fails open on HIBP outage with a WARNING log. Controlled by `HIBP_ENABLED` env var (default `true`; set to `false` in local dev/CI to skip the network call).
- Cloudflare Turnstile CAPTCHA (`VITE_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`) is enforced on **registration** and **forgot-password**. The `require_turnstile` FastAPI dependency in `core/rate_limit.py` is a no-op when `TURNSTILE_SECRET_KEY` is empty (dev/CI mode). Reset-password (`POST /auth/reset-password`) intentionally has no CAPTCHA — the email-link token is the security control at that step.
- **Phone sign-up and password reset** are screens in the mobile app (`mobile/app/register.tsx`, `mobile/app/forgot-password.tsx`, from `@platform/mobile/captcha`, mirroring MyLanguageTutor), opened from sign-in. They show the Turnstile widget in a WebView loaded as the website's origin, so the site key and its allowed hostname are the website's (`TURNSTILE_SITE_KEY` in `mobile/src/constants/api.ts`; override with `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, or set it to `""` against a local backend with no secret). The register screen sends the name as `name` (`nameField="name"`), matching `UserCreate`. Email verification and the reset link in the email still open the website. `mobile/screen-map.yaml` maps `/register` and `/forgot-password` to those screens. react-native-webview is a native module: rebuild the development build after pulling this change.
- Account-level login lockout: 5 consecutive bad-password attempts trigger an exponential lock (1 min → 5 min → 15 min → 1 hour → 24 hours). Counter auto-resets if >24 h have elapsed since the last failure. A successful password reset lifts the lock and clears the counter only for an account without 2FA; with 2FA on, the lock stays until it expires (`password_reset_lockout_update`, applied in `PlatformBaseUserManager`). Lock state stored in `users.failed_login_count`, `users.locked_until`, `users.last_failed_login_at`. Two enforcement layers: (1) `check_account_not_locked` FastAPI dependency rejects at the route level (HTTP 429) before the password is checked; (2) `UserManager.authenticate` increments the counter and applies the lock on actual password failures. Never reveal the exact lock-expiry time to callers — return a generic "Too many attempts" message. Constants: `LOCKOUT_THRESHOLD=5`, `LOCKOUT_AUTORESET_HOURS=24` in `core/config.py`. Pure policy logic (`record_failed_login`, `record_successful_login_update`, `is_locked`, `lock_duration_for`, `autoreset_update_if_stale`, `emit_locked_login_event`) lives in `platform_shared.services.account_lockout` (PR M7 — final M-series PR). MBK's `app/core/auth.py` injects the configured threshold + autoreset window when calling the shared helpers; `app/services/user/account_service.py` keeps thin back-compat shims so existing imports of `record_failed_login` / `record_successful_login` / `is_locked` from there still resolve.
- Per-IP login rate limit (10 req/5min on `/auth/jwt/login` and `/auth/totp/login`) returns the same generic 429 body as account lockout — callers cannot distinguish which gate fired. Like every per-client limit, it is keyed by `platform_shared.core.client_network.client_network_key`: the IPv4 address, or the whole IPv6 /64, so rotating addresses inside one /64 gets no fresh budget. Login, TOTP, register, password reset, email verification (`/auth/request-verify-token` + `/auth/verify`, 10 / h), the public inquiry form, wrong guest-guide PINs, the signed-out reads (organization invite preview 30 / 5 min; guest-guide share gate and every PIN try 120 / 5 min; public listing and calendar `.ics` feed 120 / 5 min; Gmail OAuth callback 30 / 5 min) and the Plaid/Twilio webhooks are `ClientNetworkLimiter`s: each /64 also shares a 5x budget with the rest of its IPv6 /48 (`client_wide_network_key`), so rotating /64s gets no fresh budget either. `tests/test_rate_limit_client_network.py` asserts they are (the shared conformance test requires it). `LOGIN_BLOCKED_RATE_LIMIT` audit event written on every per-IP block (metadata: `email_domain`, `ip` — the exact address — `network`, the key it was counted under, and `wide_network`, the /48, when the /48's shared budget refused it). Shared body string lives in `app/core/auth_messages.py::RATE_LIMIT_GENERIC_DETAIL`.
- Email verification required at registration. New accounts receive a verification email on sign-up and cannot log in until they click the link. Verification token generated by fastapi-users (`verification_token_secret = secret_key`). Resend endpoint: `POST /auth/request-verify-token`. Verify endpoint: `POST /auth/verify`. Frontend verify page: `/verify-email?token=<token>`. Existing accounts grandfathered to `is_verified=True` via a one-time Alembic data migration (`b7e9d3a14f02`) on initial deploy. The `LOGIN_USER_NOT_VERIFIED` detail is returned by `POST /auth/totp/login` (the main login path) when a user's `is_verified` is false — the frontend surfaces this with a "Resend verification email" button.
- TOTP 2FA fully wired — opt-in via Settings → Security. The three-step enrollment flow (password → QR code scan → recovery codes) is the shared `@platform/ui/components/auth/TwoFactorSetup` (`packages/shared-frontend`), rendered by `frontend/src/app/pages/Security.tsx`. Recovery codes are shown at enrollment; the user must confirm they have saved them before the modal closes. Disabling requires a current TOTP code or a recovery code (not just a password). The login flow at `frontend/src/app/pages/Login.tsx` detects `detail: "totp_required"` from `POST /auth/totp/login` and presents a challenge step; recovery codes (up to 8 alphanumeric chars) are accepted in place of a 6-digit TOTP code. RTK Query endpoints are the shared `@platform/ui/store/totpApi` with the `Totp` cache tag. User model fields: `totp_secret`, `totp_enabled`, `totp_recovery_codes` (all encrypted at rest). Resetting the password via `/auth/reset-password` leaves TOTP on: a reset only proves control of the mailbox. Someone who lost their authenticator signs in with a recovery code; turning 2FA off takes a TOTP code or a recovery code.
- Account deletion endpoint at `DELETE /users/me` (`backend/app/api/account.py`) requires password re-verification + email confirmation + TOTP code (if 2FA enabled). Performs a hard delete of the user row; all related rows cascade via FK `ondelete="CASCADE"`. Frontend "Delete my account" flow lives in `frontend/src/app/features/security/DeleteAccountModal.tsx` — on 204 response it calls `logout()` and redirects to `/login`. Service layer: `backend/app/services/user/account_service.py`.
- Data export endpoint at `GET /users/me/export` (`backend/app/api/account.py`) returns a JSON dump of every table holding the user's data in the current workspace: whole-workspace tables, plus the user's own rows in per-user domains (applicants, vendors, leases, rent, insurance, mortgages and others). Soft-deleted rows are included with their `deleted_at`. The export never gives more than the app does: a source with `read_roles` (taxpayer profiles: owner/admin) is skipped for other roles, and tax IDs in tax form fields are masked with `mask_pii` as the app masks them. Each table's columns are listed in `app/mappers/export/`; tables and columns left out (secrets, storage keys, internal bookkeeping) are listed with a reason in `app/core/account_export_constants.py`, and `tests/test_account_export_completeness.py` fails when a new table or column is neither exported nor excluded. Frontend "Download my data" button in `frontend/src/app/pages/Security.tsx` triggers a browser download as `mybookkeeper-export-<timestamp>.json`.
- Emailing a lease to its tenant (`POST /signed-leases/{id}/email-tenant`, and `/extend` with `email_tenant`) shares two allowances (`app/core/lease_email_limit_constants.py`): 5 sends per lease and 30 per user, each per hour and counted by each backend worker on its own (so up to twice that with two workers, reset on restart); the one automatic send on a lease's first generate counts against the per-user allowance only; past it the generate still succeeds, the email is skipped, and the response's `auto_email_skipped_retry_after_seconds` is the wait, which the web and phone apps add to their "made it" message (`leaseMadeText`). They are checked after the 403/404/422 checks and before anything changes, so a refused extension extends nothing; only a queued send is counted, so a 409 extension spends nothing. Past either, the answer is 429 with detail `{"code": "lease_email_rate_limited", "retry_after_seconds": N}` (the longer wait; also in Retry-After). The body is what the web and phone apps read, since the shared base query keeps no headers: they say "Try again in about N minutes" (`@mybookkeeper/api-client/constants/leaseEmailLimits.ts`, `utils/leaseEmailRateLimit.ts`, `utils/tryAgainIn.ts`). `/test/reset-auth-rate-limits` clears both allowances for e2e runs.
- Auth events logged to `auth_events` table (separate from the general data `audit_logs` table — different shape, different access pattern). Captures: login success/failure/blocked-locked/blocked-unverified, registration, email verification resend/success, password reset request/success, password change, TOTP enable/disable/verify success/failure/recovery used, OAuth connect/disconnect (Gmail), account deletion, data export. Event type constants live in `backend/app/core/auth_events.py`; the write helper is `backend/app/services/system/auth_event_service.log_auth_event()`. Admin-only read endpoint: `GET /admin/auth-events?user_id=&event_type=&since=&limit=` (requires `Role.ADMIN`). Unknown-user failed logins are logged with `user_id=NULL` and `metadata.email_domain` only — no full email stored. `auth_events.user_id` intentionally has no FK to `users` so event rows survive account deletion. The `ACCOUNT_DELETED` event is written BEFORE the cascade delete so it is included in the same transaction. Anomaly detection (e.g., credential stuffing alerts) is deferred.

### UX Patterns
- Never define components inline or inside other components — always extract to separate files and import.
- Extract reusable UI components for any pattern repeated 3+ times — loading states, empty states, badges, cards.
- Use toast banners or non-intrusive notifications for error and success feedback — never use `alert()` or modal dialogs for operation results.
- Use skeleton loaders for page loading states — never show plain text like "Loading..." as a placeholder. Skeletons should mirror the layout of the loaded page to prevent layout shift.
- Always show a loading state on buttons immediately when clicked — don't wait for the API response to indicate progress.
- Always design UI components and pages with mobile-first responsiveness — ensure touch targets are at least 44x44px, layouts work on small screens, data tables have responsive column visibility or card alternatives, and interactive elements support touch events alongside mouse events.
- Never block the UI or API responsiveness with background work — offload long-running tasks so users can continue interacting with the application.
- Always provide visible feedback for every user action — show progress during operations, confirm success on completion, and display clear error messages on failure. Never leave the user wondering if something happened.
- Before building or redesigning any page, define the information hierarchy — list every data point the page will display and justify its presence. If a data point isn't actionable on this page, it doesn't belong. Remove before adding. UX reversals (adding then removing elements) indicate the hierarchy wasn't validated before implementation.

### Data Integrity
- Always inspect actual data before fixing bugs — query the database, check API responses, examine extraction output. Never assume what the data looks like.
- Never make destructive data decisions (deletes, merges, choosing between records) based on metadata alone — always verify by inspecting the actual content of the records or documents involved.
- Never write fixes that drop, nullify, or silence valid data to avoid errors — if real data violates a constraint, fix the field mapping or the constraint, not the data. Data accuracy with the source is non-negotiable.
- Always evaluate schema changes against the full existing schema — enforce normalization (every fact stored once), referential integrity (every FK enforced with intentional cascade behavior), query efficiency (indexes support actual query patterns), type correctness (column types match the domain), and consistency (same conventions across all tables). Flag violations before implementing.
- Never introduce tech debt — every commit must leave the codebase cleaner than or equal to how it was found. If a change creates a new issue (broken test, missing validation, dead code, loose typing, missing skeleton), fix it in the same commit. Never defer new issues to a tech debt tracker — tech-debt tickets are for pre-existing issues discovered during audits, not for deferring work from the current session.

### Refactoring
- Never refactor or rewrite components without preserving all existing functionality — inventory current features before rewriting, verify each feature works after, and get explicit confirmation before removing any feature.

### Workflow
- Always run the QA generator (`g-qa`) on first use in a new project to create a domain-specific QA agent tailored to that project's tech stack and data types. Then run the generated QA agent after implementing features to write and run tests.
- Always run the pre-commit review agent (`g-pre-commit`) before committing code changes to catch security issues, logic errors, and performance problems early.
- Always run design agents (UX, architecture, data) before implementing features — design agents are solutioning partners, not post-implementation reviewers.
- Always create a new git branch for each feature or PR — never push multiple unrelated changes to the same branch. Maximum one user-facing feature per PR — multi-feature PRs make regressions impossible to isolate and reviews impossible to focus. If planning multiple features, implement and merge each separately.
- Always merge your own existing feature branches to main before starting new work — check `git branch --no-merged main` at the start of every session and create PRs for any of your unmerged branches first. Other developers' branches are their responsibility.
- When a user corrects a mistake, don't just fix it — identify the root cause and create a systemic fix (test, preference, or workflow change) so the same mistake never reaches the user again.
- Never create a new PR on the shared config repo (jkwon-claude-config) if you already have an open PR there — push additional changes to your existing open PR branch to avoid stale conflicts. Other developers' open PRs do not block you from creating your own.
- Always write and run E2E tests for every new feature before committing — verify E2E test files are staged alongside feature code and confirm a green result before proceeding. Unit tests alone are never sufficient validation for user-facing changes. Tests must cover the full user flow (form submission, API interaction, state changes, error handling), not just rendering or visibility checks.
- When a project has a targeted test runner (e.g., `scripts/run-affected-tests.sh` with a `test-map.json`), use it instead of running the full test suite. Only run the full suite when shared infrastructure changes (auth, config, models, database session, test fixtures) or when the targeted runner explicitly falls back. Keep the test map updated when adding new test files or source directories.
- Enforce critical workflow rules with automated hooks (pre-commit checks, post-test sentinels), not just preferences — if a rule is important enough to write down, it's important enough to block the commit when violated.
- Always run database migrations immediately after creating or modifying migration files — never leave migrations unapplied, as the running dev server will crash on the next request that touches new or altered columns.
- Never skip pipeline steps (design agents, test-writer, code-reviewer, pre-commit) for any reason — if completing the full pipeline isn't possible in the current session, pause and continue in the next session rather than cutting corners.
- Delegate volatile codebase reads (component APIs, schemas, route lists, test patterns) to focused Explore subagents instead of reading files individually in the main context — reserve main-context file reads for files that need to be edited.
- Never acknowledge a code quality issue, standards violation, or missing test without fixing it in the same session — if you identify something broken, fix it before committing. If the fix is too large for the current PR, create a separate branch and complete it in the same session.
- Code review runs per-PR, never retroactively across multiple PRs. Every PR must pass review independently before merging. If a retroactive review finds issues across prior PRs, that's a signal to strengthen the per-PR review agents, not to batch reviews later.
- Never mark an audit item as resolved without verifying zero remaining violations — after fixing, re-run the same scan (grep, lint, test) to confirm the count is zero. Report exact file counts with file names, not estimates. If you can't fix all violations in one pass, leave the item open with the remaining count and file list.
- Never leave test data in a dev or production database — if tests insert records via API or direct DB access, the teardown must delete them. Always verify no test artifacts remain after running tests or agents that touch live databases.
- Never combine multiple features into a single pipeline agent call — split work into one focused feature per invocation, each with its own design → implement → E2E test → review cycle, to prevent over-scoping and skipped pipeline steps.
- Before starting any development work (features, bug fixes, refactoring), check if the working directory is already in use: run `git status --porcelain` and `git branch --show-current`. If the repo has uncommitted changes or is on a feature/fix branch (not main/master), do NOT switch branches or start working — set up a git worktree with `git worktree add` and work entirely within it. This check is mandatory, not optional — skipping it causes dirty branches and merge conflicts across sessions. Only one session should create database migrations at a time.
<!-- END GLOBAL PREFERENCES — To override any of the above for this project, add your instructions below this line. -->

# CLAUDE.md

## Project

**MyBookkeeper** — a personal bookkeeping app focused on rental property management. Core value: AI-powered invoice extraction from PDFs, images, docs, and emails. Users upload documents or connect Gmail; Claude extracts structured financial data automatically.

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, TailwindCSS, React Query, React Hook Form, Recharts, Radix UI, `@platform/ui` (shared components) |
| Backend | FastAPI, Python, SQLAlchemy 2.0 (async), PostgreSQL, Alembic, Pydantic 2 |
| Auth | fastapi-users, JWT (Bearer token) |
| AI | Anthropic Claude SDK (`backend/app/services/extraction/claude_service.py`) |
| Background jobs | Two worker containers: `upload-processor` (document extraction) and `scheduler` (Gmail sync every `GMAIL_POLL_INTERVAL_MINUTES`, default daily; hourly rent reminders; hourly automatic rent-receipt sweep (only for orgs that switched on `receipt_auto_send_since`; receipts queued before that moment or more than 30 days ago are never auto-sent); transparency cost sync; daily Plaid bank sync). Both heartbeat-healthchecked; the deploy waits for them |
| File parsing | pypdf (PDF), mammoth (DOCX), openpyxl (XLSX/CSV) |

## Directory Map

```
frontend/src/
  main.tsx                # React entry point
  App.tsx                 # Router + RequireAuth + AdminLayout
  lib/api.ts              # Axios instance with auth interceptor
  lib/constants.ts        # Nav items, categories, tags, colors
  lib/auth.ts             # Login/logout/token validation
  pages/                  # Route components
  components/Layout.tsx   # Main app sidebar
  components/AdminLayout.tsx # Admin portal sidebar
  features/               # Domain feature components

backend/app/
  main.py                 # FastAPI init, route registration, CORS
  core/                   # Config, auth, tags, parsers, storage, rate limiting
  db/session.py           # AsyncSession factory + unit_of_work
  api/                    # Route handlers (flat — no subdirectories)
  models/                 # SQLAlchemy ORM — organized by domain
    documents/  email/  extraction/  integrations/  organization/
    properties/  system/  tax/  transactions/  user/
    requests/  responses/
  schemas/                # Pydantic schemas — organized by domain
  repositories/           # DB queries — organized by domain
  services/               # Business logic — organized by domain
    extraction/  documents/  email/  transactions/  tax/
    integrations/  system/  organization/  properties/
    inquiries/  listings/  storage/    # storage/image_processor.py: binds the app caps to shared image_cleaning (EXIF strip + content sniff)
  mappers/                # Data transformation (transaction, reservation, tax form)
  workers/                # Background jobs (flat)

alembic/versions/         # DB migrations
deploy/                   # Caddyfile, systemd service files
```

## Architecture

**Request flow — document upload:**
1. `Documents.tsx` → POST `/api/documents/upload` (multipart)
2. `api/documents.py` checks rate limit, saves to DB with status `processing`
3. Upload processor worker picks it up, calls `extraction/extractor_service.py` → text or base64
4. `extraction/claude_service.py` calls Anthropic API → structured extraction
5. `mappers/transaction_mapper.py` + `mappers/reservation_mapper.py` build models
6. Transaction + Document saved; UsageLog records input/output tokens
7. Frontend polls via React Query

**Listing photo upload (synchronous):**
1. `ListingPhotoManager.tsx` → POST `/api/listings/{id}/photos` (multipart, multiple files)
2. `api/listings.py` thin handler reads bytes per file, delegates to `services/listings/listing_photo_service.py`
3. Service: size cap → `services/storage/image_processor.py` (binds this app's caps to the shared `platform_shared.core.image_cleaning`: content-type sniff via header bytes, allowlist, EXIF strip via Pillow re-encode) → `core/storage.py:upload_file` → `repositories/listings/listing_photo_repo.py:create`
4. EXIF strip is mandatory — host GPS coordinates must NEVER reach the storage bucket. Tested in the shared package's `test_image_cleaning.py` (`test_strips_gps_exif_from_jpeg`).
5. Storage cleanup on DB-insert failure: best-effort `delete_file` on the just-uploaded object (logged on failure for the next sweep)

**Email sync (background):**
- `scheduler_worker.py` calls `email_sync_worker.sync_gmail_connection` per connected org on each full cycle
- Liveness: the scheduler's heartbeat is kept fresh by a background task (ticks are an hour apart, a sync can run for minutes); the upload processor's beats on every poll and every finished document. The container healthchecks are shell age tests on those heartbeat files, declared in `app.yaml` (`heartbeat_path`, `heartbeat_max_age_seconds`; they must equal `app/core/*_constants.py`, `tests/test_worker_healthcheck_wiring.py` checks); no healthcheck starts Python
- Deduped on `email_message_id` column

**Auth:**
- JWT Bearer token stored in `localStorage`
- Frontend decodes client-side for display; backend validates in middleware for audit context
- Automatic logout on 401

**Data isolation:**
- All rows filtered by `user_id` — no cross-user data access
- Cascade delete: deleting a user wipes all their data

## UX: AI Interactions

All AI-facing UI (extraction feedback, status messages, error states) should feel conversational and human — like a helpful assistant, not a system log. Use first-person ("I", "me"), casual phrasing, and show personality. Examples:
- Loading: "Hmm, let me think about that..." (not "Processing...")
- Success: "Got it, I think I understand now." (not "Feedback processed successfully.")
- Prompting action: "Want me to try again?" (not "Click to re-extract.")
- Finding related items: "I also found 5 similar documents that might have the same issue." (not "5 similar documents found.")
- Failure: "I wasn't able to figure that out. Could you be more specific?" (not "Error: extraction failed.")

## Key Conventions

**Database:**
- UUID primary keys throughout (PostgreSQL UUID type)
- Async driver (asyncpg) for app; sync driver (psycopg2) for Alembic only — use `database_url_sync` property
- `raw_extracted` is a JSONB column on Invoice — stores the full Claude response
- Never use synchronous SQLAlchemy calls in async route handlers

**Categories:**
- `Category` enum defined in `backend/app/models/invoice.py`
- Frontend repeats these as string literals in `lib/types.ts` — keep both in sync when adding categories
- `uncategorized` is for a document Claude read but couldn't categorize. A failed or unparseable read is never saved as a placeholder: emails and uploads retry it (`claude_retry_policy.py`, at most 4 email attempts), then show it as failed with a plain reason and Retry

**File extraction:**
- PDFs: try pypdf text first; fall back to Claude vision if empty
- Images: Claude vision directly
- XLSX/CSV: capped at ~500 rows to limit token usage

**Rate limiting:**
- 50 uploads/user/day — configured in `core/config.py`
- Returns 429 if exceeded

**File size:**
- Caddy caps every request body at 30 MB (decimal, `max_size 30MB` in `docker/Caddyfile.docker`) and answers 413 with no body; the clients hold one file to 29 MB (`api-client/src/constants/requestBodyLimit.ts`, checked against the Caddyfile by `requestBodyLimit.test.ts`)
- The backend's own `max_upload_size_bytes` (100 MiB, `core/config.py`) sits behind that cap
- Caddy's `read_body` timeout is 2 minutes per server, so an upload slower than that is cut off

**Claude extraction prompt:**
- Code is source of truth in `services/extraction/prompts/base_prompt.py`
- Confidence values are `"high"` / `"medium"` / `"low"` (strings, not numeric)

**Frontend proxy:**
- Vite dev server proxies `/api` → `localhost:8000` (see `vite.config.ts`)
- Production routing is two-tier:
  - Host Caddy (`infra/Caddyfile` at the monorepo root, lives at `/etc/caddy/Caddyfile` on VPS — SHARED across all apps so a deploy of one app does not wipe another's entry) is intentionally a thin TLS terminator + reverse-proxy to docker Caddy on `127.0.0.1:8094`. Only HSTS + nosniff + Referrer-Policy at this layer.
  - Docker Caddy (`docker/Caddyfile.docker`, baked into the caddy image) is the single source of truth for routing, security headers, CSP, cache-control, SPA fallback. Owns the `/api/*` → backend proxy AND serves the SPA from `/srv/frontend` baked in at build time.
- The frontend dist is built and baked into the caddy docker image (`docker/caddy.Dockerfile`). NO shared volume between api and caddy containers — image and dist are produced atomically. The pre-2026-05-01 `frontend_dist` named volume is gone (caused months-stale prod bundles because volume content didn't get refreshed when api container wasn't recreated).
- Cache strategy: `Cache-Control: no-cache` for HTML / sw.js / manifest; `Cache-Control: public, max-age=31536000, immutable` for content-hashed assets (e.g. `assets/index-AbCd1234.js`). Set in docker Caddy.
- vite-plugin-pwa was removed (2026-05-01). Service workers caching the bundle were the proximate cause of users being stuck on stale code. The kill-switch `public/sw.js` exists temporarily to clean any registered SW in existing browsers; it can be deleted once enough time has passed for all users to have visited.
- Deploy workflow auto-syncs `infra/Caddyfile` (shared) → `/etc/caddy/Caddyfile` on the VPS and runs a bundle freshness tripwire (extracts script src from live index.html, asserts the file exists in caddy container).

**MinIO storage (self-hosted, see `deploy/MINIO_SETUP.md`):**
- Default bucket: `mybookkeeper-files`. Object keys are partitioned by domain prefix: `listings/`, future `applicants/`, `expenses/`, etc. (`StorageClient.generate_key()` in `core/storage.py`).
- The backend talks to MinIO over the docker-network endpoint (`myfreeapps-minio:9000`, one MinIO shared by every app) for puts/gets/deletes; presigned URLs are signed against the public endpoint (`https://storage.<domain>`) so the browser can fetch directly. The `_DualEndpointStorageClient` in `core/storage.py` keeps these separate.
- Photo serving: `GET /api/listings/{id}` returns each `ListingPhotoResponse` with a `presigned_url` valid for 1 hour (TTL configurable via `PRESIGNED_URL_TTL_SECONDS`). The bucket is private — no anonymous reads.
- All presigned-URL injection goes through `services/listings/photo_response_builder.py:attach_presigned_urls()`. Never mint a presigned URL elsewhere — keep the seam single.
- SSE-S3 auto-encryption is enabled at the MinIO level (`MINIO_KMS_AUTO_ENCRYPTION=on`). Every object is encrypted at rest with a per-object data key, sealed by the master key in `MINIO_KMS_SECRET_KEY` (in `infra/.env`, never in an app's env file). Verify with `mc admin kms key status local`.
- Bucket initialization is idempotent — `services/storage/bucket_initializer.py` is wired into the FastAPI lifespan and creates the bucket on every backend start. Safe to call repeatedly.
- Graceful degradation: if MinIO is unconfigured or unreachable, listing reads still succeed with `presigned_url=null`; photo upload returns 503. Listing reads must never crash on a storage outage.

**Reply templates (PR 2.3):**
- Per-user, per-org templates stored in `reply_templates` (UNIQUE on `(organization_id, user_id, name)`, archived rows included, so the idempotent default-template seed can re-run safely and each org gets its own defaults).
- Variable allowlist: `$name`, `$listing`, `$dates`, `$start_date`, `$end_date`, `$employer`, `$host_name`, `$host_phone`. Defined in `backend/app/core/inquiry_enums.py:REPLY_TEMPLATE_VARIABLES`. Substitution is longest-key-first so `$host_name` never partially matches `$name`.
- Renderer is a pure function in `services/inquiries/reply_template_renderer.py` — frontend mirrors it in `app/features/inquiries/reply-template-renderer.ts` for unit-test parity but the live UI calls the backend's `/render-template` endpoint as the source of truth.
- **Auto-prepend rule (RENTALS_PLAN.md §9.3):** when the inquiry's linked listing has `pets_on_premises = true` AND a `large_dog_disclosure` is set, the disclosure is auto-prepended to the rendered body as a separate paragraph. Host should never have to remember to mention the dog. Mandatory. Sending enforces it too (`inquiry_reply_service.send_reply`): a custom or edited reply gets the disclosure added unless it, or an earlier reply to that inquirer, already says it.
- **Send order:** Gmail send first, then DB insert. If Gmail rejects, no `InquiryMessage` row is persisted and the inquiry stage doesn't advance — the user retries. Stage transitions only `new`/`triaged` → `replied`; later stages preserved.
- **Gmail OAuth scope:** `gmail.readonly` + `gmail.send` (PR 2.3 widened the default). Pre-PR-2.3 integrations have no `gmail.send` scope and trigger a reconnect banner via `Integration.has_send_scope`.

**OAuth token encryption:**
- Gmail OAuth tokens are encrypted at rest using Fernet symmetric encryption derived from `ENCRYPTION_KEY` via HKDF (see `backend/app/core/security.py`)
- The `Integration` model exposes `access_token` and `refresh_token` as hybrid properties that transparently encrypt on write and decrypt on read — callers interact with plaintext, the database stores ciphertext
- Raw encrypted values live in `access_token_encrypted` and `refresh_token_encrypted` (both `Text` columns)
- Plaid access tokens on `PlaidItem` (`plaid_items`) use the same pattern: `access_token` is a hybrid property over `access_token_encrypted`. Never log one, never return one from an API
- `key_version` (SmallInteger) tracks which key generation encrypted each row — currently always `1`
- Key rotation procedure: bump `key_version`, derive a new key with a new HKDF salt, re-encrypt lazily on the next read+write cycle, then drop the old key after all rows have been migrated
- The application will fail to start if `ENCRYPTION_KEY` is missing from the environment
- Never call `encrypt_token()` or `decrypt_token()` directly on Integration tokens — the hybrid property handles it. Explicit calls create double-encrypt / double-decrypt bugs.

**PII encryption (column-level):**
- For domains that need column-level encryption of PII (Inquiries today, Phase 3 Applicants next), use the `EncryptedString` SQLAlchemy `TypeDecorator` from `backend/app/core/encrypted_string_type.py`
- Declare columns with `Mapped[str | None] = mapped_column(EncryptedString(255), nullable=True)` — encryption / decryption happens transparently inside the type system, so services and tests interact with plaintext only
- Underlying ciphertext is Fernet, derived from the same `ENCRYPTION_KEY` master via HKDF but with a distinct `info=b"mybookkeeper-pii-encryption"` so the PII key family is isolated from the OAuth-token key family — leaking one set of ciphertexts does NOT compromise the other
- Ciphertext is non-deterministic — equality lookups on encrypted columns will NOT match (each write produces a different ciphertext for the same plaintext). Dedup must use non-PII keys (e.g. `email_message_id`, `external_inquiry_id`)
- Add a sibling `key_version: SmallInteger` column on every PII-bearing table per RENTALS_PLAN.md §8.2 — required for non-destructive future key rotation
- Add encrypted-column field names to `MBK_SENSITIVE_FIELDS` in `app/core/audit.py` so the audit log masks them as `***` (the audit listener captures values BEFORE the bind-time encryption hook fires, so without masking it would leak plaintext into audit_logs). `app/core/audit.py` builds `AUDIT_CONFIG`, which `app/main.py` passes to `create_app_lifespan`; `register_audit_listeners` requires it, and boot fails if any `EncryptedString` column is neither masked nor skipped. Nothing is registered at import time — listener + model live in `platform_shared` (PR M3).
- Phase 3 (Applicants) reuses the same `EncryptedString` type — do NOT re-implement; extend the `MBK_SENSITIVE_FIELDS` allowlist instead

## Commands

**Frontend** (run from `frontend/`):
```bash
npm run dev      # Dev server on :5173
npm run build    # TypeScript check + Vite build to dist/
npm run lint     # ESLint
```

**Backend** (run from `backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload          # API on :8000
python -m app.workers.scheduler_worker         # Scheduler (Gmail sync, reminders, cost sync)
python -m app.workers.upload_processor_worker  # Document extraction (or RUN_UPLOAD_WORKER=true in the API)
bash scripts/migrate.sh                # Apply migrations (with verification)
bash scripts/migrate.sh --status       # Check migration status
alembic revision --autogenerate -m "description"  # New migration
```

**Backend dependency management** (run from `backend/`):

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

Conflicts between top-level pins and transitive requirements (the `python-multipart` / `fastapi-users` class of prod outage) fail fast at `uv lock` time on the PR that introduces them, instead of in deploy logs days later.

**Required env vars** (see `.env.example`):
- `DATABASE_URL` — postgresql+asyncpg://...
- `ANTHROPIC_API_KEY`
- `SECRET_KEY` — JWT signing
- `ENCRYPTION_KEY` — OAuth token encryption
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Gmail OAuth
- `PLAID_ENV` / `PLAID_CLIENT_ID` / `PLAID_SECRET` — bank sync. `app/core/plaid_boot_guard.py` fails the api and scheduler at boot when any is missing (or `FRONTEND_URL` isn't https) outside `ENVIRONMENT=development|test`. OAuth banks return to `<FRONTEND_URL>/plaid-oauth`, which must be registered in the Plaid dashboard; it is the page that resumes Link after an OAuth bank. The phone app opens Link with Plaid's SDK (`react-native-plaid-link-sdk`, a native module: rebuild the development build after pulling it) and asks for a token with `platform` `ios` or `android`; Android tokens name the package `org.myfreeapps.mybookkeeper` (`PLAID_ANDROID_PACKAGE_NAME`), which must be on the dashboard's Allowed Android package names. iOS tokens send `redirect_uri` `<FRONTEND_URL>/mobile/plaid-oauth` (`PLAID_IOS_OAUTH_REDIRECT_PATH`), a universal link: it must be on the dashboard's Allowed redirect URIs too, the app claims it with `ios.associatedDomains` in `mobile/app.json` (with `ios.appleTeamId`), and the website serves `frontend/public/.well-known/apple-app-site-association` naming only that path (the shared Caddy template gives it `application/json`; it ships in the Caddy image). When the link opens Safari instead of the app, the website's `PlaidPhoneReturn` page at that path says to finish in the app. `FRONTEND_URL` must be exactly the origin: a path or port there makes every iOS link token fail with `INVALID_FIELD`. `tests/test_plaid_link_platform_matches_mobile.py` keeps them in step. A config-class Plaid code on `/link/token/create` (`PLAID_LINK_CONFIG_ERROR_CODES`) is a 503 with an ERROR log, not a retryable 502. `react-native-plaid-link-sdk` is excluded from expo-doctor's React Native Directory check (`expo.doctor` in `mobile/package.json`): the directory lists it untested on the New Architecture, but it is an Expo module and runs on this app's New Architecture build. Bank sync runs on Sync now, on Plaid's `SYNC_UPDATES_AVAILABLE` webhook (`POST /plaid/webhook`, JWT-verified), and once a day from the scheduler

## Testing

- **Frontend**: Vitest + React Testing Library (`frontend/src/__tests__/`)
  - Run: `npm test` (from `frontend/`)
  - When modifying any file under `frontend/src/`, always write or update the corresponding test file
- **Backend**: pytest + pytest-asyncio (`backend/tests/`)
  - Run: `pytest` (from `backend/` with venv active)
  - When modifying any file under `backend/app/`, always write or update the corresponding test file
  - Postgres-only tests (`MBK_TEST_POSTGRES_URL`) share one database across the xdist workers. A test that runs DDL (a migration's upgrade/downgrade, `metadata.create_all`/`drop_all`, CREATE/DROP TRIGGER, ALTER TABLE, CREATE/DROP TABLE other than TEMP, CREATE/DROP INDEX, TRUNCATE, REINDEX, VACUUM FULL, CLUSTER, LOCK [TABLE] in SHARE mode or stronger) deadlocks with other workers' writes there, even inside a rolled-back transaction, so it runs in its own database from `tests/private_postgres_database.py` (see `test_split_consistency_migration_postgres.py`) and is added to `RUNS_DDL_IN_A_PRIVATE_DATABASE` in `tests/shared_postgres_ddl.py`. `tests/test_shared_postgres_ddl.py` fails a test file that runs DDL on the shared database
- **E2E**: Playwright (`frontend/e2e/`), against the Vite dev server on `PW_PORT` (default 5173)
  - The website's error reports (`POST /api/errors`) carry the page's `Origin`, and the backend refuses (403) any origin not in `CORS_ORIGINS`, even through the Vite proxy. Put the dev server's origin in `CORS_ORIGINS`, including a worktree's offset port (e.g. `["http://localhost:5173","http://localhost:5174"]`), or `client-error-reporting.spec.ts` fails
- **Targeted test runner**: `bash scripts/run-affected-tests.sh`
  - Reads git diff, maps changed files to affected tests via `scripts/test-map.json`, runs only those
  - Use this instead of running the full suite during development
  - Falls back to full suite when shared infrastructure changes (auth, config, models, db session, conftest)
  - Force full suite: `bash scripts/run-affected-tests.sh --full`
  - Custom diff base: `bash scripts/run-affected-tests.sh HEAD~1`
- **When to update test-map.json**: When adding new test files or new source directories, add them to the relevant domain in `scripts/test-map.json`. If a new domain is needed, create a new entry. Paths are relative to `apps/mybookkeeper/`; the shared packages are `../../packages/...`. `backend/tests/test_test_map.py` fails when an entry names a file that doesn't exist, so move the entry when you move or delete a file.

## Known Gotchas

- Gmail OAuth tokens in `Integration` model are encrypted via hybrid properties — never call `encrypt_token`/`decrypt_token` on them directly (see **OAuth token encryption** above)
- Frontend JWT decode is client-side — don't rely on it for security decisions
- `Category` enum values must stay in sync between backend models and frontend types manually

## Deployment

**First-time setup** (new VPS only — run once):
```bash
# Copy SSH deploy key to /root/.ssh/deploy_key first, then:
cd /root && sudo bash setup.sh
# Prompts for: Anthropic API Key, Google Client ID, Google Client Secret
```
This installs everything (PostgreSQL, Python, Node, Caddy), clones the repo, writes `.env`, sets up systemd services, and installs management scripts to `/usr/local/sbin/`.

**Day-to-day deploys**: Merge a PR that passed CI (a direct push to main is not deployed) — GitHub Actions SSHs into the server and deploys automatically. No need to SSH in manually.

**Manual deploy** (if needed):
```bash
sudo mybookkeeper-update
```

**Management scripts** (installed to `/usr/local/sbin/`, run from anywhere):
- `sudo mybookkeeper-setup` — full server provisioning
- `sudo mybookkeeper-update` — pull, install deps, migrate, build, restart

**When to SSH into the server**:
- Restore from backup
- Check logs: `journalctl -u uvicorn -n 50`
- Debug production issues

**Database and file backup/restore** — the shared scripts, see `infra/backup/README.md`.

**Health check**: `curl https://<domain>/health` — returns DB connectivity status

## Workflow

- Branch naming: `feature/<name>`, `fix/<name>`
- PRs required before merging to main
- Always create a new branch for each feature or PR — never push multiple unrelated features to the same branch
- Use `/fix-issue <number>` to work a GitHub issue end-to-end
- Use `/review-pr <number>` to review a PR before merging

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

## Legal

**The text lives in one place, as data:** `api-client/src/constants/legal/privacyPolicy.ts` (`PRIVACY_POLICY`) and `termsOfService.ts` (`TERMS_OF_SERVICE`), shaped by `@platform/core`'s `LegalDocument`. The website renders them with `frontend/src/app/features/legal/LegalDocumentPage.tsx`, the phone app with `LegalDocumentScreen` from `@platform/mobile`. Edit the text there, never in a page or screen, so the two can't drift. A link to a website-only page (`pageLink`, like `/sms-signup`) shows as plain text on the phone.

**Routes (public, no auth required):**
- `/privacy` → `frontend/src/app/pages/PrivacyPolicy.tsx`; phone screen `mobile/app/(app)/privacy.tsx`
- `/terms` → `frontend/src/app/pages/TermsOfService.tsx`; phone screen `mobile/app/(app)/terms.tsx`
- `/support-myfreeapps` (shared Support page) → phone screen `mobile/app/(app)/support-myfreeapps.tsx`

**Last-updated dates:**
- `lastUpdated` on each document.
- When revising either policy, bump `lastUpdated` and update the date in the commit message.

**Registration acceptance checkbox:**
- Located in `frontend/src/app/pages/Register.tsx`
- Required checkbox above the submit button; submit is disabled until checked.
- No server-side acceptance log at this time (solo-dev project scope).

**Footer:**
- `frontend/src/app/components/LegalFooter.tsx` — Privacy Policy, Terms of Service, Contact links.
- Rendered in: `Layout.tsx` (authenticated app shell), `Login.tsx`, `Register.tsx`.

**PRIVACY.md** (repo root) — kept as a developer-facing summary of data rights. The canonical user-facing version is `/privacy`.

## Compact Instructions

When compacting, preserve: modified file list, any migration names, open questions about Category enum or Claude extraction prompt changes.

## Deploy verification

Last verified auto-deploy from MyFreeApps main: 2026-04-26 (post-#84 ssh-action SHA fix + SSH_HOST/SSH_USER/SSH_PRIVATE_KEY secrets configured + private key re-uploaded directly + /srv/myfreeapps switched from feat/migrate-mybookkeeper to main).
