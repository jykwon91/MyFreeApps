/* global require, module, __dirname */
const fs = require("node:fs");
const path = require("node:path");

// Native extension targets (@bacons/apple-targets) live in ./targets, outside the Expo config, so their files
// are hashed into the native fingerprint explicitly: a target change then needs a new binary, never an
// over-the-air update. The folder is listed only once it exists: fingerprinting a missing folder throws.
const targets = path.join(__dirname, "targets");

/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  extraSources: fs.existsSync(targets) ? [{ type: "dir", filePath: "targets", reasons: ["appleTargets"] }] : [],
};
