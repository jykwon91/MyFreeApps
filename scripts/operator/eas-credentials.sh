#!/usr/bin/env bash
# Run `eas credentials --platform ios` for one app with the locked eas-cli, after checking the checkout.
#
#   scripts/operator/eas-credentials.sh <app-slug>
#
# Run it in a real terminal (Terminal.app), in your main checkout. It needs your keyboard: EAS asks menu
# questions and then for your Apple sign-in, which this script never sees, stores or prints. Claude Code's `!`
# prefix has no stdin, so the menus cannot be answered there.
#
# It refuses unless the checkout is on main and level with origin/main (an old checkout lacks the
# apps/<slug>/mobile/targets that decide which bundle ids need a profile), installs the eas-cli that
# infra/eas-cli's lockfile pins (never `npx eas-cli`, which fetches whatever is newest), installs the root
# dependencies when the app has native targets, prints what to answer, then runs eas from the app's mobile folder.
set -euo pipefail

die() { echo "eas-credentials: $*" >&2; exit 1; }

[ "$#" -eq 1 ] || { echo "usage: scripts/operator/eas-credentials.sh <app-slug>" >&2; exit 2; }
slug="$1"
[[ "$slug" =~ ^[a-z0-9]+$ ]] || die "'$slug' is not an app slug (lowercase letters and digits, like myquicklist)"

[ -t 0 ] || die "stdin is not a terminal. EAS asks questions, and a command started with the '!' prefix in Claude Code has no keyboard, so every menu would fail. Open Terminal.app, cd to your MyFreeApps checkout and run: scripts/operator/eas-credentials.sh $slug"

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
mobile="apps/$slug/mobile"

[ "$(git rev-parse --git-dir)" = "$(git rev-parse --git-common-dir)" ] || die "this is a linked worktree. Run it from the main checkout, which has the installed dependencies."
branch="$(git branch --show-current)"
[ "$branch" = "main" ] || die "the checkout is on '$branch'. Run: git switch main"
git fetch --quiet origin main || die "git fetch origin main failed; check the network and try again"
behind="$(git rev-list --count HEAD..origin/main)"
ahead="$(git rev-list --count origin/main..HEAD)"
[ "$behind" -eq 0 ] || die "main is $behind commit(s) behind origin/main (an old checkout lacks the newest native targets). Run: git pull --ff-only"
[ "$ahead" -eq 0 ] || die "main has $ahead commit(s) that origin/main does not. Credentials must match what CI builds: run 'git push' (or discard them) first."
[ -d "$mobile" ] || die "$mobile does not exist on main"

eas="$root/infra/eas-cli/node_modules/.bin/eas"
npm ci --prefix infra/eas-cli --ignore-scripts
[ -x "$eas" ] || die "the locked eas-cli was not installed at $eas"

# An app with native targets (widget, share extension) resolves them from the root install.
if [ -d "$mobile/targets" ] && [ ! -d node_modules ]; then
  npm ci
fi

app_json="$mobile/app.json"
bundle="$(grep -o '"bundleIdentifier": *"[^"]*"' "$app_json" | head -1 | sed 's/.*: *"\(.*\)"/\1/' || true)"
[ -n "$bundle" ] || die "$app_json has no ios.bundleIdentifier"

bundles="$bundle"
groups="$(grep -o '"group\.[^"]*"' "$app_json" | tr -d '"' || true)"
if [ -d "$mobile/targets" ]; then
  for config in "$mobile"/targets/*/expo-target.config.js; do
    [ -f "$config" ] || continue
    suffix="$(grep -o 'bundleIdentifier: *"[^"]*"' "$config" | head -1 | sed 's/.*: *"\(.*\)"/\1/' || true)"
    [ -z "$suffix" ] || bundles="$bundles"$'\n'"$bundle$suffix"
    groups="$groups"$'\n'"$(grep -o '"group\.[^"]*"' "$config" | tr -d '"' || true)"
  done
fi
groups="$(printf '%s\n' "$groups" | sed '/^$/d' | sort -u)"

cat <<TEXT

Answers for $slug (EAS asks; you answer, and sign in to Apple when it says so):

  1. Build profile:            production
  2. What do you want to do:   set up all credentials / manage them for the production profile
  3. Distribution certificate: REUSE the existing one (never create a second)
  4. Provisioning profile:     create a NEW profile for each bundle id below. Regenerate, don't reuse, a profile
                               made before its App Group or capability existed.
$(printf '%s\n' "$bundles" | sed 's/^/       - /')
  5. App Group (on the main app and any target that lists it):
$(if [ -n "$groups" ]; then printf '%s\n' "$groups" | sed 's/^/       - /'; else echo "       none"; fi)
     The identifiers and the group must already exist in the Apple Developer portal.
  6. App Store Connect API key: add one if EAS offers it. It stays in EAS; nothing is pasted anywhere else.

TEXT

cd "$mobile"
exec "$eas" credentials --platform ios
