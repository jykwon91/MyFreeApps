# Agent helpers

Fixed procedures that sessions and subagents used to run by hand, one tool call
at a time. Run the script instead: waiting and copying cost no tokens here.
Brief an agent with "run `scripts/agent/<script>`", not with the steps.

| Script | Does |
|---|---|
| `worktree-new.sh <name> [branch] [--install]` | Worktree from fresh `origin/main` in `../MyFreeApps-worktrees/<name>`, with the main checkout's `node_modules` linked in (vitest/tsc work without `npm ci`). Workspace packages (`@platform/*`, each app's api-client) link to the worktree's own copies, so app tests run the branch's shared code. `node_modules/.package-lock.json` is a copy, so npm can't rewrite the main checkout's. Never run `npm install`/`npm ci` in a linked worktree: through the links it renames the main checkout's packages. A branch that adds or changes a workspace or dependency (a new app, `new_mobile`) needs `--install`: the worktree gets its own `npm ci` and no links, and npm is safe there. Prints the path. |
| `worktree-remove.sh <name or path>` | Unlinks those `node_modules` links one by one, never following one (it refuses to remove the main checkout, and stops at anything that isn't a link; a `--install` worktree has none), removes the worktree, deletes the branch if it's merged. |
| `pr-merge-on-green.sh <pr> [--no-merge]` | Waits until no check is pending and every required check on the base branch (`ci-gate`) has passed or been skipped, since `--admin` would bypass that rule; on any failure lists it and exits 1; otherwise `gh pr merge --squash --admin` (never `--auto`). |
| `wait-runs.sh <pr or sha> [--workflow NAME] [--timeout-min N]` | Waits for the merge commit's Actions runs and for every deploy it sets off. Push runs and deploys are expected from the workflow files at that commit (`push` paths matching its changes, or a CI run listed on it that a deploy follows), so one not created yet is still waited for. GitHub's own `Dependabot Updates` runs are ignored. A deploy counts only when its log shows it shipped the commit or a later one containing it (a deploy run's headSha is main's head when it was triggered, not what it ships). A push run cancelled because a later commit's replaced it passes only once that one succeeds. Exits 1 naming what didn't succeed, 2 (after 60 min by default, nothing having failed) naming what never appeared or is still running. Run it inside the repo. |
| `lint-changed.sh [path]` | Runs CI's Python lint (ruff version, `--select` and paths read from `ci-python-lint.yml`) on only the `.py` files the branch changes against `origin/main`, committed or not. Exit code is ruff's. |
| `install-wow-addons.sh [Addon ...]` | Copies the MGA WoW addons from `origin/main` into the game's AddOns folder: only changed files, deletes only files the repo once shipped in that folder and has since removed, keeps the installed `MGAPrices/Data.lua` and `MGADungeonQuests/BisLists.lua` (the player's packed BiS lists; written only when missing), says `/reload` or full restart (a changed `.toc` or a removed file). `WOW_ADDONS`, `REF` override. |
| `phone-env.sh` | Source it (`. scripts/agent/phone-env.sh`) for the Mac's Android SDK, JDK 17, Xcode, `$ANDROID_AVD` and `$IOS_SIMULATOR`. A phone release build (`expo run`, `expo export`, Gradle or Xcode) needs a worktree made with `worktree-new.sh --install`: the default worktree's linked `node_modules` bundles the wrong modules (1,088 of them, then "No routes found"). |
| `device-lock.py claim\|release\|status` | One user at a time for the Android emulator and the iOS simulator, first come first served. `claim <android\|ios> "<name>" --session ID --why TEXT [--timeout-min 120]` waits its turn (run it in the background): exit 0 holds the device, 3 timed out, 1 refused or withdrawn, 2 error. It prints a token: `release <device> "<name>" --token T` frees the device or leaves the queue, and `--force` instead of the token releases a claim whose user is gone. `status` shows holder and queue. A hold lasts until release or until the owner process exits (`--pid`, by default the `claude` process above the command), a queued claim also ends with its own process; both are checked by exact PID and start time, and nothing is killed. Subagents share their session's `claude` process, so an agent that ends without releasing keeps the device (and one that ends leaving a queued claim running can be granted it) until the session exits or someone releases it with `--force`: release, or stop the queued claim, before ending. One name holds or waits for one device at a time; use both devices one after the other, since holding one while waiting for the other under a second name can deadlock until a timeout. It writes its own `BACKGROUND_PROCESSES.md` rows. State is in `~/.claude/device-lock/` (`DEVICE_LOCK_DIR` overrides). |
| `bg-registry.py start\|stop "<title>" …` | Adds or closes a row in `~/.claude/BACKGROUND_PROCESSES.md` under a file lock, so agents running at once don't overwrite each other. Register before launching. |

Typical PR: `worktree-new.sh x` → edit, test, commit, push, `gh pr create` →
`pr-merge-on-green.sh N` → `wait-runs.sh N` → verify live → `worktree-remove.sh x`.

Run them in the background (`run_in_background`) when the wait is long; the
exit code is the answer.

Keep every agent Bash call to one command or a short `&&` chain. Long pipelines,
zsh array expansions and command substitution feeding arrays trip Claude Code's
"can't parse this command" prompt, which stops the session for the owner. Put
multi-step work in a script here instead.
