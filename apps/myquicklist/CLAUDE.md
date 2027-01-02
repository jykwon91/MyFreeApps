# MyQuickList -- CLAUDE.md

## Project

**MyQuickList** -- single-user, self-hosted app on the MyFreeApps platform.

**Single-user app:** There is NO `/register` route. The operator account is seeded at
boot time from `SEED_USER_EMAIL` + `SEED_USER_PASSWORD_HASH` env vars. Production boot
fails loudly if those vars are missing.

## Canonical App

**MyBookkeeper is the canonical app.** MyQuickList mirrors MBK for all Tier-1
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
apps/myquicklist/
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
| Caddy (docker) | 8106 (host) -> :80 (container) |
| Backend (uvicorn) | 8012 |
| Frontend (dev) | 5188 |
| Frontend (mocked Playwright) | 5189 |
| PostgreSQL (dev) | see docker-compose.yml |

Domain: `myquicklist.myfreeapps.org`

## Commands

**Backend** (from `apps/myquicklist/backend/`):
```bash
source .venv/bin/activate
uvicorn app.main:app --reload --reload-dir app --port 8012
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

**Frontend** (from `apps/myquicklist/frontend/`):
```bash
npm run dev       # Dev server on :5188 -- requires backend on :8012
npm run build     # TypeScript check + Vite build
npm run typecheck
npm run lint
npm test
npm run typecheck:e2e
CI=1 npx playwright test -c playwright.layout.config.ts   # mocked suite, no backend
```

**Mocked E2E (no backend)**: specs in `frontend/e2e/mocked/*-mock.spec.ts` answer every API call
with `page.route()`. They run against a Vite server on :5189 (the dev port + 1);
`PW_PORT=<port>` overrides it. Every spec imports `test`/`expect` from
`@platform/ui/test-support/crashGuard` (CI enforces it). Shared stubs and constants (`stubSignedInShell`,
`stubLogin`, `routeControls`, `constants/*`) live in `@platform/ui/test-support/`. `new_app` refuses
ports another app already uses, including this mocked port. The `web-scaffold` job in
`ci-shared-frontend.yml` runs this suite against a freshly generated app.

## Architecture Rules

**No register route.** `fastapi_users.get_register_router()` is never mounted.

**Seed user.** `_on_startup()` calls `seed_operator_user()` which checks for
`SEED_USER_EMAIL` + `SEED_USER_PASSWORD_HASH` in production and creates the user only while
the deployment has never been seeded (no row in `operator_seed`). If either env var is absent
in production, the app refuses to start. An owner who deletes the account in the app (`DELETE
/users/me`) stays deleted across restarts: the marker row has no foreign key to the user, so
the deletion leaves it. To bring the account back on purpose, run on the server (the account
starts empty; refuses if that email already has an account):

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

## Capture API

Types and endpoints live in `apps/myquicklist/api-client` (`@myquicklist/api-client`), shared by web and phone.

| Route | Does |
|---|---|
| `GET /lists` | Every list with `open_count` (entries not done), from one grouped query. The first call seeds Unsorted and the starter lists. |
| `POST /lists`, `PATCH /lists/{id}` | Add or edit a list. Unsorted can't be renamed or given another kind. |
| `POST /entries` | Save a note on Unsorted as `pending`: 201, or 200 with the same entry for a `client_id` it already has. The web client keeps one capture's `client_id` (and `captured_at`) across retries until a save succeeds. |
| `GET /entries` | Newest first; `list_id`, `done`, `q`, `limit`, `cursor` (pass back `next_cursor`). |
| `PATCH /entries/{id}` | `list_id` is the owner's decision (`corrected`, recorded as a correction). Also `done`, `consume_tag` and `text`. |
| `DELETE /entries/{id}` | 204. |
| `POST /entries/{id}/categorize` | Ask the categorizer again now: 202, with the entry back to `pending`. |

When the categorizer is unsure (below `CONFIDENCE_THRESHOLD`), the entry stays put as `failed` +
`low_confidence`, and its guess is kept in `suggested_list_id` (null if the guess was Unsorted) so the
screen can offer "Groceries?" as a one-tap confirm. A later sort, move or re-sort clears it.
Screens never show `confidence`, `category_error`, timestamps or `client_id`.

The retry sweep (run when entries are listed) picks up, with no call working on them, `pending` and
`failed` entries under the attempt cap (`MAX_AUTO_ATTEMPTS`; `low_confidence` failures excepted), plus
any `pending` entry never claimed (`category_attempted_at` null), whatever its attempts: that is a
queued manual retry lost to a restart, which spent nothing. A claimed entry past the cap is never swept
again. A call that crashes (any exception, or a failed result write) settles the entry as `failed` +
`unknown_failure`. The manual claim takes only that queued state, so repeated "Try sorting again" taps
on any worker make one call.

**Daily cap.** Each categorizer call spends one unit of the user's day (UTC) in `daily_usage_counters`
(bucket `myquicklist:user:<id>`), charged after the claim and before the call (`daily_cap_service`). The
operator gets `DAILY_CATEGORIZE_CAP` (300), a review account (a `review_account` row) `REVIEW_USER_DAILY_CAP`
(25); both must be at least 1. A spent day leaves the entry `failed` + `daily_cap_reached` (chip "Daily limit
reached, try again later"). A refused charge changes nothing and gives the claim's attempt back, so sweeps and
retries of a capped entry cost nothing, make no call and never use up `MAX_AUTO_ATTEMPTS`; once the UTC day
rolls over the sweep sorts it. Deleting the account (any route) deletes the counter.

## Phone outbox (offline saving)

On the phone, Save writes the note to a SQLite outbox before anything is sent. The outbox is shared code:
the store (the only module with SQL, and the version 1 to 2 migration) is `openOutboxStore` in
`@platform/mobile/outbox`, and the drainer, backoff and row types are in `@platform/core`
(`outbox/createOutboxDrainer`, `types/outbox/*`). This app registers one row kind, `entry` (payload
`{ text }`, see `api-client/src/utils/entryOutbox.ts`), whose sender is `features/outbox/sendCapture.ts`;
`outboxDb.ts` opens the store with `legacyTextKind: "entry"`. The drainer sends one row at a time, oldest
first, always with the note's own `client_id` and `captured_at`, so the server dedupes a resend, and holds
back a row whose `depends_on` row is still in the outbox (none of this app's rows has one yet). Sent: the row goes. No
answer, 5xx, 408, 429: exponential backoff (2 s doubling to 5 min, jittered, at least Retry-After); a
reconnect sends at once. 401 with the sign-in over: pause until the next sign-in or the app's return to the
foreground (a 401 the sign-in couldn't be renewed for, server unreachable, reads as no answer and backs off). Any other 4xx: the row
is marked `failed` and only the owner's Try again sends it again. The cap is `OUTBOX_LIMIT` (500).
The first launch of a build with the shared outbox migrates the phone's version 1 database (a `text` column) to
version 2 in one transaction, keeping every row, state, attempt count and wait; the app build cannot be
rolled back across it (an older build can no longer queue or read notes, though no row is lost).
Edits (move, tick, tag) are never queued; a note still on the phone can only be deleted.

**Privacy:** the outbox is the note text, unencrypted, in the app's private storage on the phone,
keyed by the account (`account_id` = the signed-in email). That's acceptable for a single-user phone:
only the account that wrote a note ever sends it, and signing out (after a confirm that says how many
notes will be lost) clears that account's rows. Never log note text from the outbox: error types only.
Notes from a session the server ended stay on the phone (readable by anyone with the unlocked phone and
the app's data) until the same account signs in again, when they sync, or someone signs out and confirms
clearing them. A separate "discard unsynced notes" control is out of scope for now. The account key is
the email trimmed and lowercased (the phone's session has no server user id), so signing back in with
different capitals finds the same notes.

If the store can't be opened or written, Save sends the note straight away and says the phone couldn't
keep it; the words stay in the box (taking no typing) until the server answers. The open is retried with
backoff on the next use; signing out is still allowed then, with a confirm saying the notes couldn't be
checked. One capture (`client_id` + `captured_at`) belongs to the words in the box until it's stored or
confirmed sent, whichever path Save takes, so a send whose answer was lost is never a second note. Each note backs off on its own: one the server keeps failing doesn't hold the
rest. So notes can reach the server out of the order they were jotted, by design: each carries its
`captured_at`, and the server lists by `captured_at DESC, id DESC`, so they show in jotting order. Retry-After is read by `@platform/core/utils/retryAfterSeconds` and waited at most an hour; the
table's layout is `PRAGMA user_version` 1.

## Shared inbox (notes from the Share extension)

The Share extension (`mobile/targets/share/`, below) writes one JSON file per note into the App Group container
(`group.org.myfreeapps.myquicklist`): `inbox/tmp/`, then a rename into `inbox/v1/`. A file is
`{v, client_id, captured_at, ownerId, text}`; it holds no token and calls no API. The app imports them at the start
of every outbox drain (`features/outbox/importSharedInbox.ts`; `sharedInbox.ts` is the only module that touches the
container, through the `SharedInboxStorage` adapter, and is null until the build has the App Group). Each file is
re-validated in JS (`parseSharedCapture.ts`, one reader per `v`; keep every version a shipped extension wrote), its
control characters stripped, then added to the outbox and only then deleted: a crash between loses nothing and
doubles nothing (the outbox ignores a known `client_id`). An unreadable file stays, a full outbox leaves the rest, an
unknown `v` stays for a newer app, and one that can never be read is deleted. Reports carry a code, never a note's words.

`owner-id` is a JSON file `{ownerId, account}` the app writes at sign-in (`watchSharedInbox.ts`, no outbox needed):
`ownerId` is random (not the email) and `account` is the outbox key it was made for. The extension writes under
`ownerId` only. The importer makes a NEW id whenever the file is for another account, empty, cut short or unreadable, so
a clear that failed can't hand one account's notes to the next. A file under any other id is deleted. Signing out,
deleting the account and `onAccountLeft` (the backstop, since the delete screen ignores a failed clear) delete the id
first and then the files, so a note written during the clear is dropped, never adopted. A drop box that won't clear is
reported by code and never blocks signing out or clearing the outbox. A session the server ended clears nothing, and
nothing is imported while signed out.

Text rules: the server's `control_characters.py` is mirrored exactly (C0 but tab, newline and carriage return, DEL, C1
including U+0085), and length is measured on the stripped text in UTF-16 units, which is never below the server's
code-point count. **The Swift extension must cap a note at 10,000 with `text.utf16.count`, not `String.count`.** Over
length means a bug or a hostile file, so the app deletes it.

Order and stuck files: files import oldest first (modification time, then name); a file an earlier run left
(unknown version, unreadable) is tried after all the others, so it can't keep new ones out of the 200-file run. A
failed read never deletes; a file the phone has failed to read and that is over 14 days old is deleted (code only). An
unknown version is kept for a newer app.

## Phone releases (`mobile_release: true`)

Installed store copies (TestFlight / App Store) get merged changes two ways, from workflows rendered
from `infra/templates/.github/workflows/mobile-{update,release}.yml.j2`. Both run only from main, only
on a commit that passed "MyQuickList Mobile CI" on main (`choose_deploy_commit.py`, which on a manual
run takes the newest such commit), and run eas-cli from its own lockfile in `infra/eas-cli/` (kept out
of the root workspaces so the other apps' installs don't carry it). Its `overrides` lift packages eas-cli 28.5.0 pins
at vulnerable versions (tar, node-forge, ws, semver, uuid, glob, ts-deepmerge) to patched ones; the
`ts-deepmerge` 8 override breaks `eas new`, which nothing here runs. Drop an override when an eas-cli
bump ships the fix itself. Regenerate its lockfile with Node 22: `infra/eas-cli/README.md`.

- **JS-only changes: over the air.** "Update MyQuickList app (OTA)" (`mobile-update-myquicklist.yml`)
  runs after mobile CI passes on main and publishes `eas update` to channel `production`. The app
  checks on launch (`checkAutomatically: ON_LOAD`) without waiting (`fallbackToCacheTimeout: 0`): it
  starts from the cached or embedded bundle, offline included, and a downloaded update applies on the
  next launch. expo-updates rolls back to the embedded bundle if an update crashes on launch.
- **Native changes: a new binary.** `runtimeVersion` is the native fingerprint (policy `fingerprint`),
  so an update only reaches binaries with identical native code. A new native dependency, an SDK
  upgrade or native `app.json` config changes it: the OTA run then fails with "A new binary is
  required" and publishes nothing. Run "Release MyQuickList app" (`mobile-release-myquicklist.yml`,
  Actions > Run workflow; tick Android to also build for Play): it builds the `production` profile
  on EAS from a clean `npm ci`, submits it to App Store Connect, and then starts the OTA workflow,
  so JS commits refused while the native change waited reach the new binary.
- The gate is `.github/scripts/eas_release_gate.py`: it compares the commit's fingerprint with the
  newest finished store build's (`runtime.version` in `eas build:list --json`) before publishing, and
  after publishing fails the run if `eas update` published under another runtime version.
- The `apk` profile (internal Android installs) is on channel `preview`, which nothing publishes to
  automatically; `eas update --channel preview` targets it by hand.

**One-time operator setup** (no secret goes in the repo or in chat). The commands use the locked CLI:
from the repo root run `npm ci --prefix infra/eas-cli --ignore-scripts`, then
`EAS="$PWD/infra/eas-cli/node_modules/.bin/eas"`, and run `$EAS ...` from `apps/myquicklist/mobile`.

1. Create or edit two GitHub environments (Settings > Environments): `mobile-update` and
   `mobile-release`. The first mobile CI run on main after this merges creates `mobile-update` by
   itself, with no branch rule, so edit it then. For each, set Deployment branches and tags to
   "Selected branches" with only `main`. At expo.dev, signed in as `jykwon91`, create an access token
   (Settings > Access tokens) and add it to both environments as the secret `EXPO_TOKEN`. Until then
   both workflows check out the repo and then fail at "Check that EXPO_TOKEN is set". To make every
   store release wait for approval, add yourself under "Required reviewers" on `mobile-release` only
   (a reviewer on `mobile-update` would hold every OTA update).
2. Run `scripts/operator/eas-credentials.sh myquicklist`, once, in **Terminal.app** (not Claude Code's `!` prefix:
   EAS asks menu questions and `!` has no keyboard, so the script refuses without a terminal). It checks your
   checkout is on main and level with origin/main, installs the locked eas-cli, prints the answers for each bundle id
   (the app, `.widget`, `.share`) and the App Group, then runs `eas credentials --platform ios`: reuse the
   distribution certificate, create a new provisioning profile per bundle id, add an App Store Connect API key. EAS
   stores them; GitHub never holds Apple credentials. The workflow passes `--freeze-credentials`, so it never creates them.
3. Put the app's Apple ID (App Store Connect > the app > App Information > Apple ID, digits only) in
   `eas.json` as `submit.production.ios.ascAppId`, in a PR. The release workflow refuses to build
   without it, because a non-interactive submit needs it.
4. Run "Release MyQuickList app" for the first store build. Don't build the first release on the Mac:
   a worktree's `node_modules` can differ from a clean install, and the runner's clean `npm ci` is
   what the OTA gate computes fingerprints from. That build contains expo-updates, so OTA updates can
   reach it.
5. Android (optional): `$EAS credentials --platform android`, add a Google service account key for Play
   submissions, and upload the first build to Play by hand (Google requires it). Then tick Android when
   running the release workflow.

**Verify the first time:** `$EAS build:list --platform ios --channel production --distribution store
--status finished --limit 1 --json` shows the build's `runtime.version`; the OTA run's "Compare the
native fingerprint" step logs the same value for an unchanged native tree. After the next JS-only merge,
the OTA run's summary names the platforms published, `$EAS update:list --branch production --limit 1`
lists it, and the TestFlight app shows the change after two cold starts (download, then apply).

**Rolling back a bad update:** `$EAS update:rollback <bad-group-id>` (the group must be the newest on its
branch and runtime version; it republishes the group before it, or the binary's embedded bundle if
there is none), or `$EAS update:republish --group <good-group-id>` to republish a specific earlier
group. Group ids come from `$EAS update:list --branch production`. Then revert the bad PR right away:
otherwise the next mobile CI run on main publishes the bad commit again. A bad binary can't be pulled
from installed phones: expire it in TestFlight and release a fixed one.

**Never roll back across the outbox migration** (the update that moved the phone outbox to `@platform/mobile`,
database layout 2): a phone that has migrated and runs older JS (a rollback, republishing an older group, or
expo-updates falling back to the store build's embedded bundle after a launch crash) can't open the outbox,
so offline saving stops until a newer update arrives. Online saves still work, and no queued note is lost.

## Widgets, Control Center control and deep links (iOS, 1.1)

Native iOS targets come from `@bacons/apple-targets` (a plugin in `mobile/app.json`; `ios.appleTeamId` is the
owner's team, the same as MyBookkeeper's). `mobile/targets/widget/` is a SwiftUI WidgetKit extension, bundle id
`org.myfreeapps.myquicklist.widget`, deployment target iOS 17:

- **Home Screen:** small tile "Jot it down…" (kind `JotWidget`); medium (`QuickLinksWidget`, an
  `AppIntentConfiguration`): the "Jot it down…" bar plus three buttons, a list named in the widget's settings
  (free text, default Groceries, a literal in `QuickLinksIntent.swift` that must equal `WidgetCopy.defaultList`),
  Lists and Search. **Lock Screen:** accessoryCircular, Rectangular and Inline, all open Capture.
  **Control Center / Lock Screen controls / Action button** (iOS 18 and later, `#available`): `JotControl` types a
  note without opening the app (below); `OpenControl` ("Open QuickList", `OpenCaptureIntent`) opens Capture. iOS 17
  has no controls: its Home and Lock Screen widgets are taps that open Capture, as on 18.
- A widget shows no user data (no counts, no note text) and never opens the website; it only opens
  `myquicklist://` links. `mobile/app/+native-intent.ts` (via `src/utils/routeForSystemPath.ts`) is the only
  place a link becomes a route: `capture` -> `/?focus=1`, `lists` -> `/lists`,
  `lists?name=<list name>` and `lists?search=1` -> `/lists?focus=search`. Anything else, `delete-account` and every
  other route included, lands on `/`. Capture and Lists read `focus`/`name` from the route and clear it
  (`useCaptureLinkFocus`, `useListLinks`); a link never clears a draft, and the cursor goes to its end. A name no
  list has shows the toast "Couldn't find that list." and stays on Lists. A link is never stored and replayed after
  sign-in: signed out, the guarded stack shows sign-in and the link is dropped.
- `mobile/fingerprint.config.js` makes `targets/` part of the native fingerprint, so a Swift-only edit changes the
  runtime version (the default fingerprint doesn't read it). `test_conformance_mobile_native.py` fails without it, and
  `test_conformance_phone_apps.py` reads every URL in `targets/widget/**/*.swift` against `src/constants/widgetLinks.ts`.
  CI runs `expo prebuild --platform ios --no-install` (`_mobile-checks.yml`), which proves the targets generate into the
  Xcode project; it does not compile the Swift, so build it as below. `WidgetLink.swift` is the only file that builds
  URLs, `OpenControl` runs `OpenCaptureIntent` (an `OpenURLIntent` result), and the Swift default list must
  equal `WidgetCopy.defaultList` (the conformance test checks all three).
  Root `package.json` overrides `glob` to `^15.0.5` for `@bacons/apple-targets@5.0.0` (and its `@xmldom/xmldom` and
  `uuid` under `@bacons/xcode`): the copies it pulls in have advisories, and the dependency review refuses them.
  The `5.0.0` pin is deliberate: an unversioned key does not reach the nested copies; move it with the plugin.

Run and test (iOS simulator only): claim the simulator
(`scripts/agent/device-lock.py claim ios <name> ...`), then from `apps/myquicklist/mobile`
`npx expo run:ios --device <UDID>` (Debug; `--configuration Release --no-bundler` against a TLS backend for a
build with its JS embedded, which is what cold-start tests need). Long-press the Home Screen > + > QuickList
for the widgets; Edit Widget sets the list. Links: `xcrun simctl openurl <UDID> myquicklist://capture`
(also `lists`, `lists?name=Groceries`, `lists?search=1`, `delete-account` to see it land on Capture), on a
killed app (`simctl terminate`) and a running one. Jest: `routeForSystemPath.test.ts`, `widgetLinks.test.tsx`.

**Type from the control (iOS 18+, no app launch).** `JotControl` is a `ControlWidgetButton` running `JotTextIntent`
(`targets/widget/`), so Control Center, the Lock Screen's two bottom slots and the Action button can save a note
without the app opening:

- The intent has `openAppWhenRun = false`, and a `String?` parameter `note` (in the parameter summary: iOS 18's
  `requestValue` does nothing otherwise). It reads `owner-id` first (`InboxContainer.readOwner()`); signed out it says
  "Open QuickList and sign in once." and writes nothing, and the text prompt never appears. Then it calls
  `$note.requestValue(...)`: the system's text / dictation prompt, the one Shortcuts' "Ask for Input" shows. Words go
  through `TextSanitizer.noteText` (control characters out, ends trimmed, U+FEFF included); empty says "There was
  nothing to save."; over 10,000 UTF-16 units says so and saves nothing (the Share extension cuts, but a control
  can't show a counter first, so a silent cut would lose words). It re-reads `owner-id` after the prompt, and writes
  one file through `InboxWriter` (inbox/tmp, then a rename into inbox/v1, excluded from backup, `client_id`,
  `captured_at`, `ownerId`): the same file the app already imports on the next open or foreground, so nothing in
  JavaScript changed. The answer is "Saved to QuickList". It holds no token and makes no network call.
- **Locked phone.** `authenticationPolicy` is `.alwaysAllowed` (`IntentAuthenticationPolicy`: "allows the app intent to
  run at any time, including when the device is locked"; the other cases, `requiresAuthentication` and
  `requiresLocalDeviceAuthentication`, would make a Lock Screen control ask for Face ID first). That is safe here
  because the intent only writes a NEW note and never reads, lists or shows one. The one file is written with
  `completeUnlessOpen` protection, not the Share extension's `complete`: `complete` can't create a file while the
  phone is locked, and `completeUnlessOpen` can (the file is unreadable again once closed, until the phone is
  unlocked). `InboxWriter.Protection` carries the choice; the Share extension keeps `complete`. The `inbox`, `tmp`
  and `v1` directories are created with `completeUntilFirstUserAuthentication` (they hold only random file names), so
  a Jot while locked works even when it is the first write ever and neither the app nor the Share extension has made
  them; the notes inside keep their own protection. Unverified on a locked device (the simulator doesn't enforce data
  protection): it is on the real-phone checklist.
- **A flood can't fill the phone or block the owner.** Both writers (same byte-identical `InboxWriter`) refuse a new note
  when `inbox/v1` already holds `ShareConstants.pendingFilesMax` = 200 files (equal to the importer's
  `SHARED_INBOX_MAX_FILES_PER_RUN`; a conformance test holds them equal), saying "QuickList has notes waiting; open it
  to sync." (the Share editor keeps the text so it can be copied; the intent returns that dialog). A retry of a note
  already waiting is never refused. The importer takes the oldest 200 files per run, so one run can drain a full box,
  and a flooded box never stops the owner's own notes: they queue behind at most 200 files and import in order. At the
  outbox's own limit (`OUTBOX_LIMIT` = 500 notes not yet synced) the importer stops and every file waits, and the
  writers' 200-file cap then refuses more, with the same dialog, until a signal lets the outbox drain.
- The widget target now has the App Group `group.org.myfreeapps.myquicklist` (`targets/widget/expo-target.config.js`)
  and a `PrivacyInfo.xcprivacy` (file timestamps, C617.1). Seven drop box files in `targets/widget/` are
  byte-identical copies of the Share extension's (`InboxContainer`, `InboxWriter`, `ShareConstants`, `ShareError`,
  `SharedCapture`, `SharedInboxOwner`, `TextSanitizer`); `test_conformance_share_extension.py` fails when they differ,
  so edit the share file and copy it over. The same test holds the intent to its promises (never opens the app,
  never reads a note, no network, keychain or logging, UTF-16 cap, owner checked before the prompt and before the write).
- The Home and Lock Screen widgets stay taps that open Capture (`widgetURL`/`Link`). A widget's `Button(intent:)` runs
  its intent in the background with no screen to host the text prompt; no documented way to show one was found and it was
  not tried, so none is used: only a control, Shortcuts, Siri and the Action button present the prompt.
- Older than iOS 18: there is no control, so nothing falls back; the Home and Lock Screen widgets still open Capture.
- The widget target needs the App Group in its provisioning profile: see "Operator steps (the widget's App Group)" below.
- Two controls ship together, named so the gallery tells them apart: "Jot a note (type here)" (`JotControl`, the text
  prompt) and "Open QuickList to write" (`OpenControl`). If a control tap turns out not to show the prompt on a real
  phone, the second one is the working fallback.
- **The result dialog may not show from a control.** Shortcuts shows "Saved to QuickList"; a control may run the intent
  and show nothing (or only a brief confirmation). Don't rely on the dialog: the note is in the drop box either way.
- Verify on a real iPhone (a simulator has no Control Center or Lock Screen controls), each of: a Control Center tap, a
  Lock Screen slot, the Action button, each with the phone locked and unlocked. Dictate and type; the result dialog; a
  first-ever Jot while locked on a fresh install (no inbox directories yet); VoiceOver and a large Dynamic Type size;
  then open QuickList and see the note under "Just captured". The Shortcuts app on the simulator runs the same
  intent ("Jot a note"), which is how it was checked on the simulator.

**Native-release steps (the 1.1 store build).** Adding the widget changes the fingerprint, so the OTA workflow
refuses JS updates for 1.0 builds from the moment this is on main, and publishes again once the 1.1 binary is the
newest finished store build. Merge it only after 1.0 is approved. Then:

1. One-time, interactive, in Terminal.app: `scripts/operator/eas-credentials.sh myquicklist` for the new bundle id
   `org.myfreeapps.myquicklist.widget` (create or reuse its provisioning profile; it shares the team's
   distribution certificate). The release workflow passes `--freeze-credentials`, so without this the build fails
   at signing. (The App Group the Share extension adds changes the app's own profile too: see its steps below.)
2. Run "Release MyQuickList app", as for any native change, then check the build's `runtime.version` as above.
3. A Control Center control and Lock Screen widgets can't be checked on the simulator's Lock Screen alone: after
   TestFlight installs it, add each once on a real iPhone.

## Share extension (iOS, 1.1)

`mobile/targets/share/` is a Share extension (SwiftUI in a `UIHostingController`), bundle id
`org.myfreeapps.myquicklist.share`, iOS 17, shown as "QuickList" in the share sheet. It takes plain text, one
http/https link (saved as the page title, a newline, then the link) and up to 5 photos, shows the text in an editor
with a "used / 10,000" counter, and on Save writes one note file into the Shared inbox above. The activation rule
in `Info.plist` is an explicit dictionary (text, one web URL, 5 images), never `TRUEPREDICATE`.

- **Photos:** each is shrunk with ImageIO (`CGImageSourceCreateThumbnailAtIndex`, longest side 3,072 px, to stay under
  the extension's memory limit), read with Vision (`VNRecognizeTextRequest`, accurate, language correction), one at a
  time; the text of all photos is joined with a blank line. The image is never written anywhere and its pixels are
  never kept: only the extracted text can end up in the note file, after the person has seen and can edit it. No text
  found shows "No text found in this photo." and writes nothing.
- **Trust boundary:** the extension has no token, no keychain access group and makes no network call. It reads
  `owner-id` from the container and, if that is missing or unreadable (signed out), says "Sign in to QuickList on
  this phone, then share again." and writes nothing. It writes `inbox/tmp/<client_id>.json`, then renames it into
  `inbox/v1/`, with `NSFileProtectionComplete` and excluded from backup. A failed write shows "Couldn't save this
  note." with Copy and Done, text kept.
- **App Group `group.org.myfreeapps.myquicklist`** is on the app (`ios.entitlements` in `app.json`), the Share
  extension (`targets/share/expo-target.config.js`) and the widget (for the Jot control), and there is no keychain sharing.
  `test_conformance_share_extension.py` holds the Swift constants (group, paths, version, 10,000 UTF-16 cap, note
  fields) equal to `constants/sharedInbox.ts` / `parseSharedCapture.ts`, the privacy manifest equal to the APIs
  the Swift calls, and bans network, keychain, logging, force unwraps and image writes in `targets/share/`.
  `PrivacyInfo.xcprivacy` declares one required-reason API: file timestamps, reason C617.1 (the writer reads the
  modification date of files in the App Group container to clear stale files from `inbox/tmp`); UserDefaults, disk
  space and boot time are not called. A new call to one of those needs its reason code in the same change. Notes' words and image data are
  never logged. Swift keeps one type per file, strings in `ShareCopy.swift`.
- The Share extension changes the native fingerprint: same hold as the widgets (merge after 1.0 is approved).
- `sites/landing/public/myquicklist/privacy/` says shared photos are read on the phone, only the extracted text is
  kept, and it waits on the phone until sent. Keep it true.

Test on the iOS simulator (claim it first, as above): a Release build against a TLS backend (see Widgets), sign in,
then from Safari share a page (the editor shows title and link), from Photos share a photo with text, one without
text, and several at once, and from a text selection share text. After Save, `xcrun simctl get_app_container <UDID>
org.myfreeapps.myquicklist groups` shows the container: `inbox/v1/<id>.json` is there until the app is opened, when it
appears under "Just captured" and the file goes. Signed out, nothing is written.

**Operator steps (before the release that carries the Share extension).**

1. In the Apple Developer portal, register the identifier `org.myfreeapps.myquicklist.share` and the App Group
   `group.org.myfreeapps.myquicklist`, and add the App Group to `org.myfreeapps.myquicklist`, the share
   identifier.
2. Interactively, in Terminal.app (`scripts/operator/eas-credentials.sh myquicklist`, not `!`): select the main bundle id `org.myfreeapps.myquicklist` and
   regenerate its provisioning profile (it now carries the App Group capability), then do the widget and share bundle
   ids in the same session. The release workflow passes `--freeze-credentials`, so without this the build fails at signing.
3. Then run "Release MyQuickList app". The App Store Connect review notes should say: "To test sharing, sign in with
   the review account, open Safari or Photos, tap Share, choose QuickList, and tap Save; the note appears under
   'Just captured' the next time the app opens."

**Operator steps (the widget's App Group, for the Jot control; after the share-extension steps above).**

1. In the Apple Developer portal, open the identifier `org.myfreeapps.myquicklist.widget`, enable App Groups, tick
   `group.org.myfreeapps.myquicklist`, and save.
2. Run `eas credentials --platform ios` in Terminal.app (with `scripts/operator/eas-credentials.sh` once that script
   exists; until then the command as written): production profile, the widget target
   (`org.myfreeapps.myquicklist.widget`), generate a NEW provisioning profile. The release passes `--freeze-credentials`, so
   without the new profile the build fails at signing.

## Review account (App Store review)

Apple's reviewers sign in with a throwaway non-superuser account made by the CLI on the server. It is
verified, has no 2FA, gets sample notes already sorted (no Claude call; running create again adds
nothing) and the lower `REVIEW_USER_DAILY_CAP`. Every command refuses `SEED_USER_EMAIL` and any
superuser, and act only on accounts `create-review-user` made (they have a `review_account` row), never on an
ordinary user. The commands and the daily-cap rule are the shared `platform_shared` ones (`review_user_service`,
`cli.review_user_commands`, `user_daily_cap_service`); the `review_account` table is this app's own `ReviewAccount`
(`models/user/review_account.py`, declared with the shared `ReviewAccountMixin`), which it hands to them. This app
supplies its user manager, sample notes and account deletion (`services/user/review_user_service.py`). Run them from the DigitalOcean console, in `/srv/myfreeapps/apps/myquicklist`:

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
longer needed (this removes its lists, notes, sessions, error reports and daily counter).

## Deployment

**VPS path:** `/srv/myfreeapps/apps/myquicklist`

**Required env files (must exist on VPS before first deploy):**

| File | What it is |
|---|---|
| `apps/myquicklist/.env` | Compose-level -- only `DB_PASSWORD` |
| `apps/myquicklist/backend/.env.docker` | App-level -- all other secrets; see `backend/.env.docker.example` |

Seed both in one shot on the VPS -- secrets are auto-generated, deploy values
stamped, and the command prints a checklist of operator-external values
(Sentry DSN, SMTP, Turnstile) to fill in. Re-run with `--check` to verify:

```bash
cd /srv/myfreeapps
PYTHONPATH=packages/shared-backend python3 -m platform_shared.infra.seed_env --app myquicklist
```

No-SSH alternative: set the per-app repo secrets (slug uppercased +
`_SENTRY_DSN`, `_SMTP_USER`, `_SMTP_PASSWORD`, `_EMAIL_FROM_ADDRESS`,
`_TURNSTILE_SECRET_KEY`, `_MINIO_ACCESS_KEY`, `_MINIO_SECRET_KEY`, single-user
apps also `_SEED_USER_EMAIL` + `_SEED_USER_PASSWORD_HASH`) via `gh secret set`,
then dispatch the "Seed VPS env files" workflow:
`gh workflow run seed-env.yml -f app=myquicklist`.

**Critical env vars:**

| Var | Required | Notes |
|---|---|---|
| `SEED_USER_EMAIL` | Yes (prod) | Operator login email |
| `SEED_USER_PASSWORD_HASH` | Yes (prod) | bcrypt hash -- generate with `python -c "from passlib.hash import bcrypt; print(bcrypt.hash('yourpassword'))"` |
| `SECRET_KEY` | Yes | JWT signing key -- generate with `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | Yes | Fernet key for PII -- generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `DATABASE_URL` | Yes | Full async postgres URL |
| `TURNSTILE_SECRET_KEY` | Yes (prod) | /forgot-password is behind Turnstile and the boot guard refuses to start in production without it (empty only in dev/test) |

**Routing:**
- Domain: `myquicklist.myfreeapps.org`
- Host Caddy proxies to docker Caddy on `127.0.0.1:8106`
- Docker Caddy owns `/api/*` -> backend proxy, SPA fallback, security headers

**Health check:**
```bash
curl http://127.0.0.1:8106/health
```

## Tech Debt Policy

mode: log-only

New project. Fix only Critical severity items that directly block the current
feature. Log everything else as a tech-debt ticket in the backlog tracker.
