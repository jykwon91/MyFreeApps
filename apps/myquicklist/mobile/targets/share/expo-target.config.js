/* global module */
/** @type {import('@bacons/apple-targets').Config} */
module.exports = {
  type: "share",
  name: "share",
  displayName: "QuickList",
  // Appended to the app's bundle id: org.myfreeapps.myquicklist.share (its own `eas credentials` entry).
  bundleIdentifier: ".share",
  deploymentTarget: "17.0",
  // The App Group is the drop box the extension writes notes into and the app imports from. It is on this target and
  // the main app only: not the widget (which holds no data) and not keychain sharing (the extension holds no tokens).
  // Keep in step with ios.entitlements in app.json and SHARED_INBOX_APP_GROUP in src/constants/sharedInbox.ts.
  entitlements: {
    "com.apple.security.application-groups": ["group.org.myfreeapps.myquicklist"],
  },
};
