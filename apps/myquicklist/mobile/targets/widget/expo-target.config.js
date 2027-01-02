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
  // The Jot control writes one new note into the App Group drop box (the same one the Share extension writes to) and
  // reads the owner-id file there. It never reads a note. No keychain sharing: the widget holds no tokens.
  // Keep in step with ios.entitlements in app.json and SHARED_INBOX_APP_GROUP in src/constants/sharedInbox.ts.
  entitlements: {
    "com.apple.security.application-groups": ["group.org.myfreeapps.myquicklist"],
  },
};
