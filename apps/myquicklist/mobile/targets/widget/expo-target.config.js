/* global module */
/** @type {import('@bacons/apple-targets').Config} */
module.exports = {
  type: "widget",
  name: "widget",
  displayName: "QuickList",
  // Appended to the app's bundle id: org.myfreeapps.myquicklist.widget (its own `eas credentials` entry).
  bundleIdentifier: ".widget",
  // The Home Screen widget needs 17; the Control Center control is guarded with #available(iOS 18).
  deploymentTarget: "17.0",
};
