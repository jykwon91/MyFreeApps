# CLAUDE.md

## Project

**MyFreeApps** — a monorepo containing shared infrastructure packages and multiple SaaS web applications.

## Structure

```
MyFreeApps/
├── packages/
│   ├── shared-backend/      # Python: "platform_shared" — auth, DB, encryption, audit, storage
│   ├── shared-core/         # npm: "@platform/core" — logic shared by web and mobile
│   ├── shared-frontend/     # npm: "@platform/ui" — React components, hooks, utils
│   └── shared-mobile/       # npm: "@platform/mobile" — React Native theme + components
├── apps/
│   ├── mybookkeeper/        # Personal bookkeeping + AI invoice extraction
│   └── (future apps)
├── infra/templates/
│   ├── scaffold/            # new_app's template (web + backend)
│   └── scaffold-mobile/     # new_mobile's template (Expo). An npm workspace, so its
│                            # dependencies are locked before any app uses them
├── sites/
│   └── landing/public/      # myfreeapps.org — static page linking every deployed app
│                            # (served by host Caddy; deploy-landing.yml; keep in sync
│                            # with infra/Caddyfile — test_landing_page.py enforces it)
│                            # public/jason/ = portfolio page; its screenshots come from
│                            # sites/landing/capture/ (see its README — never from prod)
├── .github/workflows/       # Per-app deploy workflows
└── package.json             # npm workspaces root
```

## Conventions

- Each app is independently deployable with its own Docker Compose, database, and CI/CD workflow
- Shared packages are installed locally (Python: `pip install -e`, npm: workspaces)
- Each app has its own CLAUDE.md with app-specific instructions
- Every route a signed-out caller can reach charges a rate limiter or is listed with a reason in
  that backend's `tests/test_anonymous_routes_limited.py`. The test walks every mounted route
  (`platform_shared.testing.anonymous_routes`): a route counts as signed in only when a
  fastapi-users user dependency in its tree answers a request without credentials with 401, so
  `current_user(optional=True)`, webhooks, API keys and bearer secrets are anonymous; it counts as
  limited when its code calls `check`/`try_acquire` on a limiter. The walk doesn't judge the key:
  use a `ClientNetworkLimiter` (or `make_check_client_network_limit`, which also logs refusals)
  for signed-out callers. Charge it in a route dependency (`make_check_client_network_limit`,
  `make_check_provider_webhook_limit`), so it runs before the endpoint reads the body or raises: the
  walk fails a route whose only limit is inside its endpoint unless the test's `_LIMITED_IN_ENDPOINT`
  gives the reason it can't be a dependency. `test_conformance_limiters.py` fails a backend (or the scaffold) without the test.
  The same file also runs the probe (`platform_shared.testing.anonymous_route_probe`), which sends each anonymous
  route a request and requires a limiter charge keyed on the caller's network, made before the database is touched
  or the endpoint runs, and a 429 once that budget is spent. A route it can't drive is listed with a reason
  (`not_probed`, `refusal_not_driven`). FastAPI reads a JSON body before any dependency runs, which no limit can precede.
- Changes to `packages/` trigger deploys for all consuming apps
- Every vitest and jest config loads `packages/shared-core/test-support/pinTestEnvironment.cjs` first (`test_test_environment_pinned.py` checks): it pins the unit tests to en-US and UTC, so a machine set to German or to another zone passes the tests CI does. `TEST_TZ=Asia/Kolkata` runs them in another zone. A test that reads the clock's zone builds its input from local parts, never from a UTC string or `toISOString()`.
- Pull-request CI has ONE entry point, `.github/workflows/ci.yml`: its `changes` job runs `.github/scripts/ci_changes.py` once and calls each area's workflow (`workflow_call`) only when affected. The only required check is `ci-gate`, which waits for every job in `ci.yml`. A new CI workflow must be called from `ci.yml`, listed in `ci-gate`'s `needs:`, and given a rule in `ci_changes.py` (`test_ci_changes.py` fails otherwise). Tests run once, on the pull request:
  - A workflow that a deploy or phone update follows (`workflow_run`) keeps a `push` trigger, and that run has one job, `merged-pr-passed` (`.github/scripts/merged_pr_passed.py`): it fails, and nothing deploys, unless the commit is a merged PR whose `ci-gate` passed. A commit refused that way also holds back later ones whose PR was tested before it landed. Give every other job in it `if: github.event_name != 'push'`. A CI workflow nothing follows has no `push` trigger.
  - `.github/workflows/nightly.yml` runs every suite on main, because two PRs can pass alone and break together; such a break may already be deployed when it's found. A failure opens an issue labelled `nightly-tests`. A new CI workflow must be called there too (`test_nightly_tests.py`).
  - A MyGamingAssistant PR that changes nothing the website is built from (`mygamingassistant_layout` in `ci_changes.py`) runs a short list of its browser suite (`frontend/e2e/constants/prLayoutSpecs.ts`); every other one, and the nightly, runs all of it.

## Commands

**Shared backend package** (from `packages/shared-backend/`):
```bash
pip install -e .       # Install in dev mode
pytest                 # Run shared package tests
```

**Shared frontend package** (from `packages/shared-frontend/`):
```bash
npm install            # Install via workspaces (run from monorepo root)
```

**Shared mobile package** (from `packages/shared-mobile/`; needs Node 22):
```bash
npm run typecheck && npm run lint && npm test
```

**Add mobile to an existing app** (from `packages/shared-backend/`):
```bash
python -m platform_shared.infra.new_mobile <slug>     # apps/<slug>/mobile, mobile: true, CI workflow
python -m platform_shared.infra.screen_map --app <slug>
```
It also wires the app into `ci.yml`, `ci_changes.py` and `dependabot.yml`, adds the backend's `mobile_auth.py` and its test with the route mount (when the app signs in on the phone), and, for an app whose website has no `/register` route, leaves out the sign-up screen. `apps/<slug>/mobile/screen-map.yaml`
gives every web route a `screen:` or a `not_on_mobile:` reason, and CI fails on a web route
with no entry, a route it can't read, or a frontend with no routes (those last two for every
app, `mobile` or not). It catches added, renamed and removed pages, not edits to an existing page.
For those, the `mobile-sync` check fails a PR that changes `apps/<slug>/frontend/src` once that
app has a built screen, unless the PR also changes `apps/<slug>/mobile` or its description has a
`Mobile: <why not>` line. It proves a decision was made, not that the two apps match.

A phone app never has a screen, tab, menu row or link that just opens that app's own website: build the
screen in the app, or leave the page off the phone with a `not_on_mobile:` reason. `@platform/mobile` has no
website hand-off to import, and `test_conformance_phone_apps.py` fails if `ComingToAppScreen`, `WebLink`,
`useOpenWebsite` or a `webPath` comes back in any phone app, the shared package or the scaffold, or if the
website's URL is passed to `openLink`/`openURL`. Sign-in's props make `tsc` refuse a screen with no in-app
path: `onForgotPassword` is required, plus either `onCreateAccount` or `registration="invite_only"`. Opening
another site (an authenticator app, a donation page through `useOpenLink`) is fine, and so is the Turnstile
WebView loading the website's origin for the captcha. A phone app that signs in must also set its own
`TURNSTILE_SITE_KEY` default in `mobile/src/constants/api.ts` (the scaffold leaves it empty); the conformance
test fails on an empty one.

A phone app with no sign-in (MGA, a public read-only library) sets `mobile_sign_in: false` in app.yaml: its
backend then needs no `/auth/mobile` routes, but still takes `POST /errors`, and the phone app must have no sign-in
screen or session (`test_conformance_client_errors.py` checks both). `RootProviders` and `installErrorReporting` take no
`session` there.

Mobile versions move only with an Expo SDK upgrade (`expo install --fix`), so CI's `expo-doctor`
skips its version check, which would otherwise fail on every Expo patch release. React and
react-native stay exact. Web Dockerfiles leave `packages/shared-mobile` out on purpose: that
keeps react-native out of their `npm ci`. Web code must not import `@platform/mobile`.

Phone apps run only in a development build, never Expo Go: react-native-keyboard-controller (which
keeps fields above the Android keyboard) is a native module Expo Go doesn't include, and it throws when
it's imported, so the app dies at its root layout. Install one once per device with
`eas build --profile development` (each app's `eas.json`) or `npx expo run:android` / `npx expo run:ios`,
and rebuild it after adding a native dependency. Then `npm start` (`expo start`) serves JavaScript to it;
expo-dev-client makes that the default target.

Before the first `eas build` in MyJobHunter, MyLanguageTutor or MyRecipes, run `npx eas-cli init` once in
its `mobile/` directory, interactively, as owner `jykwon91`. It links the EAS project and writes its id
into `app.json`: commit that change. MyBookkeeper, MyQuickList and MyFoodLog are already linked. An internal iOS build for a device
installs only on registered devices, so run `npx eas-cli device:create` and register the iPhone first;
`eas build --profile development-simulator --platform ios` builds for the iOS Simulator, which needs no registered
device.

`mobile_release: true` in app.yaml (MyQuickList and MyFoodLog so far) renders the app's phone release workflows:
`mobile-update-<slug>.yml` publishes JS over the air with EAS Update after the merged PR's mobile CI passed, and
refuses when the native fingerprint differs from the store build; `mobile-release-<slug>.yml` is the manual
store build and submit (both from main only, in the `mobile-update`/`mobile-release` GitHub environments, with
eas-cli from `infra/eas-cli`'s own lockfile). The app also needs expo-updates, `runtimeVersion` policy `fingerprint` and the
eas.json channels (`test_conformance_mobile_release.py` checks them). `automated_mobile_update: false` renders the OTA workflow with only its manual trigger, for an app with
no store build yet (the fingerprint gate refuses every automatic run until then); leave it out (default true) once the
first build is submitted. Setup and operator steps: `apps/myquicklist/CLAUDE.md`.

An app with a mobile version keeps its API types and endpoints in `apps/<slug>/api-client`, shared by its web and mobile code and held to the same platform-neutral rules as `@platform/core`. The render step copies it into the web image when `package.json` is present.

### Before the first App Store submission

Before the first submit, prepare the review notes, a trimmed screen recording and a working reviewer account: Apple's
review asks for them (Guideline 2.1) and a missing one costs a round trip. Run
`scripts/agent/store-preflight.py <slug> --online [--listing PATH] [--last-store-version X]` first; it checks
what the repo and the public URLs show (icon, version, `ascAppId`, permission texts, in-app delete and export, review
account CLI and cap, privacy and support pages, landing card, the listing draft's existence) and exits 1 on a FAIL.
It can't see these, so do each by hand:

- Review notes and a trimmed screen recording are written and ready to attach, covering every feature a permission
  string or a capability mentions.
- The reviewer account exists (`create-review-user` on the server) and its password was generated into the clipboard
  by a password tool and typed only into App Store Connect's review fields: never printed, pasted in chat, or kept in
  an argument or env var. It is disabled after approval.
- Screenshots come from a scratch backend with made-up data, never production.
- Age rating and the App Privacy (data collection) answers match what the app and its privacy page actually do.
- The store name is available: check it when you create the app in App Store Connect, before anything else depends on it.
- The version is >= 1.0.0 and higher than any version Apple has approved: Apple closes a version train once approved, so a build reusing it is refused (ITMS-90186/90062). `--last-store-version` or `--online` checks it.
- Export compliance: `ios.config.usesNonExemptEncryption` in `app.json` matches the answer in App Store Connect.
- The store listing (name, subtitle, description, keywords, support and privacy URLs) is drafted outside the repo.
- Credentials: `scripts/operator/eas-credentials.sh <slug>`, run by the owner in Terminal.app (see the app's CLAUDE.md).

**Per-app commands**: See each app's own CLAUDE.md.

## Workflow

- Mechanical steps have scripts in `scripts/agent/` (worktree setup/teardown, wait for checks and merge, wait for deploys, install the WoW addons). Use them, and brief subagents to use them, instead of running the steps by hand.
- Never run `npm install`/`npm ci` in a worktree from `scripts/agent/worktree-new.sh`: its `node_modules` links to the main checkout's, and npm renames the packages there. A branch that adds or changes a workspace or dependency uses `worktree-new.sh <name> <branch> --install`, which gives the worktree its own install.
- Branch naming: `feature/<name>`, `fix/<name>`
- PRs required before merging to main
- One feature per PR — never combine multiple features
