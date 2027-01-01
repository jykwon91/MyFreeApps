# infra/eas-cli

The EAS CLI that the phone release workflows (`mobile-update-*.yml`, `mobile-release-*.yml`) and the
`eas-cli` job in `ci-mobile.yml` install with `npm ci --prefix infra/eas-cli --ignore-scripts`. It is
not a root workspace, so the apps' lockfile and installs don't carry it.

**Regenerate the lockfile with Node 22 (npm 10)**, the Node those workflows use: other npm versions
resolve `overrides` differently and write a lockfile that CI's `npm ci` rejects as out of sync. In a
copy of this directory (not inside a worktree whose `node_modules` are links):

```bash
node --version   # v22.x
npm install --package-lock-only --ignore-scripts
npm ci --ignore-scripts && node_modules/.bin/eas --version && npm audit
```

`overrides` lift packages eas-cli pins at vulnerable versions to patched ones. Keep each override
unconditional (`"uuid": "^11.1.1"`, not `"uuid@<11.1.1"`): npm 10 doesn't apply a range-keyed override
to every nested copy. Drop an override once an eas-cli release ships the fix.
