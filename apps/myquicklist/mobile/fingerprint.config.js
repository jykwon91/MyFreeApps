/* global module */
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  extraSources: [{ type: "dir", filePath: "targets", reasons: ["appleTargets"] }],
};
