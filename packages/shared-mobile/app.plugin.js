/* global require, module */
// The Expo config plugin every phone app lists as "@platform/mobile" in app.json.
//
// Android destroys and recreates the activity on any configuration change its manifest doesn't list in
// android:configChanges. React Native then starts a second root, and the app's state (screen stack, form
// input, scroll) starts over. expo-router 58.0.33+ keeps the router bound to the newest root through that
// (routerSurvivesActivityRelaunch.test.tsx), so it no longer breaks navigation. A font size change from
// system settings does this while the app is open, and React Native re-lays out text in place when the
// activity handles the change itself, so the activity keeps running and nothing is lost.
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const HANDLED_CONFIG_CHANGES = ["fontScale"];

function addHandledConfigChanges(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const current = (activity.$["android:configChanges"] ?? "").split("|").filter(Boolean);
  const missing = HANDLED_CONFIG_CHANGES.filter((change) => !current.includes(change));
  activity.$["android:configChanges"] = [...current, ...missing].join("|");
  return manifest;
}

function withPlatformMobile(config) {
  return withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = addHandledConfigChanges(modConfig.modResults);
    return modConfig;
  });
}

module.exports = withPlatformMobile;
module.exports.addHandledConfigChanges = addHandledConfigChanges;
module.exports.HANDLED_CONFIG_CHANGES = HANDLED_CONFIG_CHANGES;
