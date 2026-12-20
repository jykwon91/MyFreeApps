/* global require, module, process */
// The one Metro config every phone app (and the scaffold) uses: `module.exports = require("@platform/mobile/metro")(__dirname)`.
//
// Metro's transform cache defaults to one directory under the OS temp folder, shared by every Metro on the
// machine. Agents run Metro from several worktrees at once, and one was served another worktree's code (its
// screenshots showed the wrong screens). Each project root gets its own cache directory, keyed by its
// resolved absolute path, so no two checkouts ever read each other's entries.
// EAS and CI set EXPO_METRO_CACHE_* to restore a build cache on purpose; that case keeps Expo's own stores.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { FileStore } = require("@expo/metro-config/file-store");

function cacheRootFor(projectRoot) {
  const key = crypto.createHash("sha1").update(fs.realpathSync(projectRoot)).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), "metro-cache-by-root", key);
}

function getMetroConfig(projectRoot) {
  // Expo finds the npm workspace root by itself and adds it to Metro's watch folders and module paths,
  // so shared packages and hoisted dependencies resolve with no extra config. `new_mobile`'s CI job runs
  // `expo export` to prove that keeps working.
  const config = getDefaultConfig(projectRoot);
  if (process.env.EXPO_METRO_CACHE_RESTORE_DIR || process.env.EXPO_METRO_CACHE_OUTPUT_DIR) return config;
  config.cacheStores = [new FileStore({ root: cacheRootFor(projectRoot) })];
  return config;
}

module.exports = getMetroConfig;
module.exports.cacheRootFor = cacheRootFor;
