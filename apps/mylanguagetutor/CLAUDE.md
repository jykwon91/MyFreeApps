# MyLanguageTutor -- CLAUDE.md

## Project

**MyLanguageTutor** -- multi-user, voice-first AI language tutor on the MyFreeApps
platform. Learners pick a scenario (ordering at a cafe, asking directions, ...)
and hold a spoken conversation with an AI tutor that replies in the target
language and gently corrects mistakes.

**Multi-user app:** public self-serve registration (`/auth/register`, Turnstile +
per-IP rate limit, email verification required before login). A platform admin
is seeded at boot from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD_HASH`. The
backend auth shell mirrors `apps/myrecipes` (the most recent multi-user app).

## Domain

Registries in `backend/app/domain/` are the single source of truth; the DB
CHECK constraints and the API validation derive from them.

| Registry | Values |
|---|---|
| `languages/` (`LanguageConfig`, frozen) | `es` -- Spanish, Latin American, STT/TTS locale `es-MX` |
| `levels.py` | `beginner`, `some_phrases`, `conversational` |
| `scenarios/` (`Scenario(slug, title, goal, goals, order)`) | greetings, repair-phrases, about-me, cafe, paying, directions, likes-weekend, appointment, free-talk (order 1-9) |
| `session_status.py` / `turn_status.py` | session `active` / `ended`; turn `complete` / `partial` / `failed` |

Tables:
- `tutor_session` -- one practice conversation (user, language, scenario,
  level, status, turn_count, created/updated/ended timestamps).
- `tutor_turn` -- one learner utterance + tutor reply, ordered by `seq`
  (unique per session). Transcript columns (`learner_text`, `reply_text`,
  `corrections_json`, `translation_text`) are `EncryptedString` + `key_version`.
- `tutor_profile` -- one row per learner: onboarding language + level.
- `daily_usage_counters` -- the shared per-user daily quota table (same shape
  as MGA's). Buckets `ltutor:user:<id>` and `ltutor:global` hold cost units.

Every tutor table carries `user_id` FK -> `users.id` `ON DELETE CASCADE`, so
account deletion removes all tutor data. Repositories filter by `user_id` on
every read; another user's session is a 404. `build_export` includes every
session with its turns. **Never log transcript text** -- log ids only.

**Retention.** A session idle (`updated_at`) for `LTUTOR_TRANSCRIPT_RETENTION_DAYS`
(default 90, ended or abandoned) is hard-deleted with its turns by
`services/tutor/retention_service.py`, driven by `retention_loop.py`: a task the
lifespan starts, running once at boot and then every
`LTUTOR_RETENTION_PURGE_INTERVAL_SECONDS` (default 86400). Deletes go through the
ORM so each session is audited; turns go by FK cascade, so no transcript text
reaches `audit_logs`. A learner can also delete one session (`DELETE /sessions/{id}`)
or the account at any time. `GET /data-retention` reports the window (the same setting) and
the Security page, on the website and the phone, says it under the export line. The purge is
backed by the `(updated_at, id)` index of migration 0011.

**Turnstile on session start.** `POST /sessions` (not turns or reads) takes
`require_turnstile` (token in `X-Turnstile-Token`), so a farm of verified accounts
can't script sessions to exhaust the global cost cap. The website and the phone app
show the check above the composer until the conversation exists, and
`usePracticeSession` takes the token through its `sessionCaptcha` config (spent on
every attempt, so it resets after each). It returns `canStart`; Send and the microphone stay off, with
`PRACTICE_COPY.checkFirst` shown, until the check is done. `frontend/e2e/mocked-turnstile/` runs it with a
fake widget (plus one smoke test on Cloudflare's always-pass TEST site key) through `playwright.turnstile.config.ts` (its own dev
server, so the mocked suite never sees the check).

**Full-stack E2E.** `frontend/e2e/full-stack/` (`npm run test:fullstack`, `playwright.fullstack.config.ts`) boots the real
backend and the dev server against a migrated Postgres. It refuses to start unless `DATABASE_URL` and `DATABASE_URL_SYNC` are set, so it never falls back to a developer's `backend/.env` database, and each test deletes its conversations in `afterEach`. Sign-in is the boot-seeded admin, and Claude is replaced by a
scripted fake (`APP_FAKE_CLAUDE=1`, `app/test_helpers/fake_claude.py`, the same class the pytest `fake_claude` fixture uses).
The flag is behind the same boot guard as `APP_ENABLE_TEST_HELPERS`: it refuses to boot outside an explicit
development/test `ENVIRONMENT`. CI runs it as `frontend-fullstack-e2e / mylanguagetutor`; the mocked specs stay for
states a real backend can't be put in on demand.

API (router prefixes are resource names, never `/api`; all require a verified
user at the router level): `GET /languages`, `GET /scenarios?language=es`,
`POST /sessions`, `GET /sessions` (paginated, newest first),
`GET /sessions/{id}` (turns by seq), `POST /sessions/{id}/end`,
`DELETE /sessions/{id}`, `GET|PUT /profile` (`null` before onboarding),
`GET /usage/today[?session_id=]` (caller's remaining fraction only; `cap_reached` sized for that conversation's next turn, or a first turn),
`POST /sessions/{id}/turns` (SSE), `POST /feedback/corrections` (204; body `turn_id` + `correction_index`).

Each correction card (website and phone) has a quiet "Not right?" that posts to `/feedback/corrections`. The backend checks the turn is the caller's and the index names a real correction (404 `correction_not_found` otherwise), then logs a WARNING with user, session, turn ids and the index, never any text; it is searchable by turn id and is not stored. The ids are in the log message itself, because the app's log format prints only the message. Sending once per correction is enforced by the clients only (the card turns into "Thanks, noted."); the server logs every POST it accepts and is bounded only by the per-user limiter (`report_limiter`, 20/min, per worker). A tap in the few milliseconds before a turn's corrections are saved gets a 404 and shows the retry message.

The website's `/history` lists the caller's conversations (`GET /sessions`, newest 100) and `/history/:sessionId` shows one read-only with its corrections and a confirmed delete. Rows show the scenario, date and turn count, never a mistake count. The phone has no history screen yet (`not_on_mobile` in `mobile/screen-map.yaml`).

Phone sign-in (`backend/app/api/mobile_auth.py`, routes from
`platform_shared.api.mobile_auth_router`, file identical to MyBookkeeper's):
`POST /auth/mobile/login` (login + TOTP rate limits and lockout),
`POST /auth/mobile/refresh` (rotates the refresh token; a reused one ends the
session), `POST /auth/mobile/logout`, `GET /auth/mobile/sessions` and
`DELETE /auth/mobile/sessions/{id}` (the caller's signed-in devices).

## Conversation loop

`POST /sessions/{id}/turns` streams SSE events in this order:
`turn.started`, `reply.delta`*, `reply.done`, `corrections`, `done`
(or `error` then `done` on a mid-stream failure). Pre-stream refusals are
plain HTTP errors: 404 `session_not_found`, 409 `session_ended` /
`session_turn_limit`, 429 `daily_limit_reached` / `turn_in_progress` /
burst limiter, 503 `tutor_unavailable` (global cap, kill switch, or no key).

- **Three Claude calls per turn.** Reply (Haiku, streamed) and corrections
  (Sonnet, JSON) run in parallel; the translation (Haiku) runs after
  `reply.done` and rides the `corrections` event. Model ids come from
  Settings (`LTUTOR_*_MODEL`) -- never hardcode them in services.
- **Cost caps.** Every turn reserves an upper-bound estimate in cost units
  (see `core/config.py`) against the per-user and global daily buckets, then
  reconciles to actual usage. `LTUTOR_GLOBAL_DAILY_UNITS=0` is the kill switch.
  One turn in flight per user (`services/tutor/turn_slots.py`).
- **Disconnects.** A client that drops before the first reply token pays only
  for usage already known (the corrections call, if it finished) and the rest
  is released, the same as an upstream error before any token. Once a reply
  token has streamed, a drop before `reply.done` keeps the reservation charged.
  After `reply.done`, the corrections and translation run in their own task
  that a disconnect doesn't cancel: the turn is saved `complete` with them and
  charged its actual usage (the turn slot stays held until they finish; if
  finishing fails, the turn is still `complete` and keeps the reservation).
  The slot is per worker, so `prepare_turn` also refuses a new turn
  (`turn_in_progress`) while the session has a `partial` turn with no reply
  text younger than `ltutor_unsettled_turn_max_age_seconds`. The event stream
  comes from the `_turn_events` dependency, which closes it before the slot is
  released: FastAPI never closes a streaming route's generator itself.
  Before `reply.done` a turn is `partial` or `failed`. Clients don't abort a
  turn after `reply.done`, and show a note if its corrections never arrive.
  The phone, back from the background, keeps waiting while any data (keep-
  alives included) arrives and gives up after `RESUMED_TURN_SILENCE_MS` of
  silence (longer than the server's keep-alive interval).
- **Frontend.** Speech recognition and TTS are the browser's Web Speech API
  (no audio reaches our servers). The SSE body is read with `fetch` +
  `eventsource-parser` because `EventSource` can't POST or send a bearer token:
  the api-client's `createStreamTurn` (request + refusal mapping) and
  `readTurnStream` (body -> `parseTurnEvent`) take the `fetch` by injection, and
  the web's `features/tutor-stream/streamTurn.ts` only wires in the browser's
  `fetch`, the `localStorage` token and the 401 sign-out. The phone's
  `mobile/src/lib/streamTurn.ts` wires in `expo/fetch`, the in-memory token, one
  sign-in renewal on a 401 (`@platform/core`'s `renewAfterUnauthorized`, which
  the axios interceptor uses too) and the same sign-out. The conversation state
  machine is the api-client's `hooks/usePracticeSession`, handed that
  `streamTurn`. Replies are spoken sentence by sentence (the api-client's
  `utils/sentenceChunker.ts`), in the voice `utils/voiceForLocale.ts` picks, at
  `constants/speechRates.ts`. The phone speaks them with `expo-speech`
  (`mobile/src/hooks/useTutorVoice.ts`, its voice from `mobile/src/utils/voiceIdForLocale.ts`); Hermes has no `Intl.Segmenter`, so
  there the chunker uses its punctuation fallback. Browsers without recognition
  (Firefox) get labelled typed practice.
- **Speaking.** Tap to talk on both platforms: one utterance (`continuous`
  off, interim results on), sent once the learner goes quiet; tapping the mic
  while the tutor speaks stops its voice first (barge-in), and Replay / Slow are disabled
  while listening (`utils/canReplay`, exposed as `useVoiceInput().canReplay`) so the tutor's voice
  is never heard as the learner's answer. The api-client's
  `hooks/useVoiceInput` owns the mode, phase and which composer shows
  (`utils/composerView`), with the shared copy in `constants/voiceCopy` and the
  error mapping in `utils/recognitionFailure`. One rule on both platforms,
  decided per attempt (`types/speech/recognition-attempt`: anything heard, a
  final result, a stop asked for): what was heard is sent when the recognizer
  ran out of speech (`no-speech`, `speech-timeout`) or the answer ended
  normally (`utils/endedNormally`: the learner's own stop -- tap, or "Type
  instead" -- or a final result already arrived). An error after a normal end
  still sends and shows no failure, only a refused microphone (some Android
  phones answer stop with `client` or a no-match, or deliver an error queued
  behind the final result); a stop with nothing heard ends quietly. Any other
  error drops what was heard (`utils/keepsHeardSpeech`), and an abort always
  does. iOS `interrupted`, or `audio-capture` / `client` / `busy` after words
  were heard (Android has no interruption signal), is the `interrupted`
  failure, shown as the calm `VOICE_COPY.interrupted` ("Listening was
  interrupted, so nothing was sent..."). With nothing heard those codes are
  `unavailable`: a missing or blocked microphone fails after the recognizer
  starts (Chrome; iOS maps unknown errors to `audio-capture`). Each app only wraps its
  recognizer. The phone uses `expo-speech-recognition` (exact pin; its major
  tracks the Expo SDK, so it moves by hand in an SDK upgrade) via
  `mobile/src/hooks/useSpeechInput.ts`. It requires on-device recognition where
  the phone has it for the language (Android: `installedLocales`; iOS can't say
  per language, so it's always requested and applied natively where available),
  and its privacy notice says which; the read notice is kept per privacy level
  in SecureStore. Listening is aborted (nothing sent) in the background and on
  leaving the screen; iOS listens in
  `playAndRecord` + `defaultToSpeaker` (`LISTENING_AUDIO_SESSION`) and lets the
  session go once listening ends (also after the screen closes mid-utterance). iOS runs
  start/stop/abort in no fixed order, so each tap is an attempt whose events count
  only once its own `start` arrives; a stop or abort asked for earlier is sent then. An attempt left behind by a closed screen
  is aborted, and a new attempt isn't sent to the phone until it has ended. Jest maps the module to
  `mobile/test-support/fakeSpeechRecognition.ts`. Adding it needs a new native build.
- **Copy rules.** No pronunciation scoring, no "fluent", no "native speaker",
  no streak guilt. Corrections are hedged ("It looked like you said...")
  because the transcript may be a mishearing.

**Adding a language / scenario / level** requires an alembic migration that
rewrites the matching CHECK constraint (the migration freezes literal value
lists). `tests/test_domain_registries.py` fails CI -- against both the models
and the migrated database -- if a registry drifts from its constraint.

## Canonical App

**MyBookkeeper is the canonical app.** MyLanguageTutor mirrors MBK for all Tier-1
and Tier-2 infrastructure byte-for-byte (auth, security, Docker, Caddy, deploy workflow)
except for:
- App name, ports, and domain
- Multi-user auth shell (register router + seeded admin), mirrored from MyRecipes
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
apps/mylanguagetutor/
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
|-- api-client/             @mylanguagetutor/api-client -- platform-neutral API layer
|-- docker/
|-- frontend/
|-- mobile/                Expo phone app (screen-map.yaml maps every web route)
|-- docker-compose.yml
`-- CLAUDE.md
```

## Port Assignments

| Service | Port |
|---|---|
| Caddy (docker) | 8102 (host) -> :80 (container) |
| Backend (uvicorn) | 8010 |
| Frontend (dev) | 5182 |
| PostgreSQL (dev) | see docker-compose.yml |

Domain: `mylanguagetutor.myfreeapps.org`

## Commands

**Backend** (from `apps/mylanguagetutor/backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload --reload-dir app --port 8010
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

**Frontend** (from `apps/mylanguagetutor/frontend/`):
```bash
npm run dev       # Dev server on :5182 -- requires backend on :8010
npm run build     # TypeScript check + Vite build
npm run typecheck
npm run lint
npm test
```

**Mobile** (from `apps/mylanguagetutor/mobile/`; needs Node 22):
```bash
npx eas-cli build --profile development   # Once per device (or npx expo run:android / run:ios); not Expo Go, see the root CLAUDE.md
npx expo start    # Serves the development build. Against the live API; set EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_WEB_BASE_URL for a local backend
npm run typecheck
npm run lint
npm test
EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK=1 npm run doctor
```

The phone app signs in through the shared `/auth/mobile/*` routes. Email verification
is the link in the email, which opens the website. `mobile/screen-map.yaml` gives every
web route a phone screen or a reason it isn't on the phone -- update it when adding or renaming a page.

**Phone sign-up and password reset** are screens in the mobile app (`app/register.tsx`,
`app/forgot-password.tsx`, from `@platform/mobile/captcha`, mirroring MyRecipes), opened from sign-in.
They show the Turnstile widget in a WebView loaded as the website's origin, so the site key and its allowed
hostname are the website's (`TURNSTILE_SITE_KEY` in `mobile/src/constants/api.ts`; override with
`EXPO_PUBLIC_TURNSTILE_SITE_KEY`, or set it to `""` against a local backend with no secret).
The reset link in the email still opens `/reset-password` on the website. react-native-webview
is a native module: rebuild the development build after pulling this change.
Security is a phone screen too (the shared `SecurityScreen` from `@platform/mobile`, mirroring
MyJobHunter): display name, two-step sign-in, data export and Delete account. Its calls are
`GET|PATCH /users/me`, `/auth/totp/*` and `GET /users/me/export`, all served today.

**API client** (from the monorepo root):
```bash
npm run typecheck --workspace=@mylanguagetutor/api-client
npm run lint --workspace=@mylanguagetutor/api-client
npm test --workspace=@mylanguagetutor/api-client
```

RTK Query endpoints, their request/response types, the SSE turn-event parser,
the turn stream (`createStreamTurn` / `readTurnStream`, `fetch` injected), the
turn refusal/error mapping, the `usePracticeSession` conversation hook, the
session state types and the pure speech helpers (`sentenceChunker`, `spokenSentences`,
`speakableText`, `voiceForLocale`, `primaryLanguage`, `replayRate`, `constants/speechRates`,
the transcript and recognition-failure helpers) and the voice-input hook `useVoiceInput`
live in `apps/mylanguagetutor/api-client`
(`@mylanguagetutor/api-client`), shared with the phone app (`mobile/`). Import them
as `@mylanguagetutor/api-client/<dir>/<file>`. The package must stay
platform-neutral: no DOM, `window`, `localStorage`, Web Speech API or global
`fetch` -- the platform parts (the `streamTurn` wiring, the speech hooks that
call the Web Speech API, `expo-speech` or `expo-speech-recognition`, the privacy ack's storage) stay in each app.
`voiceForLocale` ranks any voice list by locale (with optional enhanced/local
hints), and each platform maps its own voices onto it. The api-client's `src/globals.d.ts`
declares only the globals both platforms have (`AbortController`, `TextDecoder`). One type per file in its `src/types/`.

## Architecture Rules

**Register route.** `fastapi_users.get_register_router()` is mounted behind
`check_register_rate_limit` + `require_turnstile` (see `app/main.py`).

**Seed admin.** The lifespan runs the shared `build_seed_admin_hook`, which
creates the platform admin from `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD_HASH`
when set.

**Layered:**
- Routes -> Services -> Repositories; never import ORM/DB in route handlers
- One model per file, one schema per file

**Enums:**
- App domain enums are `String(N)` + `CheckConstraint("col IN (...)")` -- never SQLAlchemy Enum type
- Exception: the platform `user.role` column uses the postgres `user_role` ENUM
  (the shared User model binds `SAEnum(Role, name="user_role")`); migration `0001`
  creates the type. Don't model `user.role` as `String` -- that mismatches the model
  and the app fails the first auth INSERT with `type "user_role" does not exist`.
- The auth table is the plural `users` (multi-user; matches MyBookkeeper,
  MyJobHunter, MyRecipes and the shared register test factory's raw SQL).
  App tables are singular (`tutor_session`, `tutor_turn`).

**Timestamps:**
- `DateTime(timezone=True)` on every datetime column
- `created_at` + `updated_at` with both Python and server defaults

**UUIDs:**
- `uuid.uuid4()` Python default -- never `uuid-ossp` Postgres extension

## Deployment

**VPS path:** `/srv/myfreeapps/apps/mylanguagetutor`

**Required env files (must exist on VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/mylanguagetutor/.env` | Compose-level -- only `DB_PASSWORD` |
| `apps/mylanguagetutor/backend/.env.docker` | App-level -- all other secrets; see `backend/.env.docker.example` |

Seed both in one shot on the VPS -- secrets are auto-generated, deploy values
stamped, and the command prints a checklist of operator-external values
(SMTP, Turnstile, seed admin) to fill in. No Sentry -- this app is in
`_SENTRY_EXEMPT`. Re-run with `--check` to verify:

```bash
cd /srv/myfreeapps
PYTHONPATH=packages/shared-backend python3 -m platform_shared.infra.seed_env --app mylanguagetutor
```

No-SSH alternative: set the per-app repo secrets (slug uppercased +
`_ANTHROPIC_API_KEY`, `_SMTP_USER`, `_SMTP_PASSWORD`, `_EMAIL_FROM_ADDRESS`,
`_TURNSTILE_SECRET_KEY`, `_MINIO_ACCESS_KEY`, `_MINIO_SECRET_KEY`,
`_SEED_ADMIN_EMAIL` + `_SEED_ADMIN_PASSWORD_HASH`) via `gh secret set`,
then dispatch the "Seed VPS env files" workflow. To reuse another app's
mailbox / Turnstile / admin values, dispatch with `copy_from=myrecipes`:
`gh workflow run seed-env.yml -f app=mylanguagetutor`.

**Critical env vars:**

| Var | Required | Notes |
|---|---|---|
| `SEED_ADMIN_EMAIL` | Recommended | Platform-admin login email (seeded at boot) |
| `SEED_ADMIN_PASSWORD_HASH` | With the email | bcrypt hash -- generate locally, never paste the password anywhere |
| `SECRET_KEY` | Yes | JWT signing key -- generate with `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Yes | Fernet key for PII -- generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `DATABASE_URL` | Yes | Full async postgres URL |
| `TURNSTILE_SECRET_KEY` | Yes (prod) | Protects /auth/register + /forgot-password + POST /sessions; the frontend needs the matching site key at BUILD time |
| `ANTHROPIC_API_KEY` | Yes (prod) | The tutor. The lifespan boot guard refuses to start in production without it. Also set a ~$20/mo spend limit in the Anthropic console |
| `LTUTOR_REPLY_MODEL` / `LTUTOR_CORRECTIONS_MODEL` / `LTUTOR_TRANSLATION_MODEL` | No | Defaults `claude-haiku-4-5` / `claude-sonnet-5` / `claude-haiku-4-5` |
| `LTUTOR_USER_DAILY_UNITS` / `LTUTOR_GLOBAL_DAILY_UNITS` | No | Daily cost caps (defaults 250000 / 650000 ~= $0.25 / $0.65). Global `0` = kill switch |
| `LTUTOR_CORRECTIONS_UNIT_WEIGHT` | No | Sonnet price relative to Haiku (default 2.0) |

**Routing:**
- Domain: `mylanguagetutor.myfreeapps.org`
- Host Caddy proxies to docker Caddy on `127.0.0.1:8102`
- Docker Caddy owns `/api/*` -> backend proxy, SPA fallback, security headers

**Deploys are automatic** on push to main (`automated_deploy: true` in
`app.yaml`) since the conversation loop shipped.

**Microphone.** `permissions_policy_self: [microphone]` in `app.yaml` renders
`microphone=(self)` into the Caddy `Permissions-Policy` header -- the voice UI
needs it. Edit `app.yaml` and re-render; never hand-edit the Caddyfile.

**Health check:**
```bash
curl http://127.0.0.1:8102/health
```

## Tech Debt Policy

mode: log-only

New project. Fix only Critical severity items that directly block the current
feature. Log everything else as a tech-debt ticket in the backlog tracker.
