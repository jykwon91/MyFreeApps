/* global require, module */
// The per-checkout Metro cache directory, in its own file so a test can load it without loading Expo.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

function cacheRootFor(projectRoot) {
  const key = crypto.createHash("sha1").update(fs.realpathSync(projectRoot)).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), "metro-cache-by-root", key);
}

module.exports = { cacheRootFor };
