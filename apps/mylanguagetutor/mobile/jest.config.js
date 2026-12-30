require("../../../packages/shared-core/test-support/pinTestEnvironment.cjs");
const { transformIgnorePatterns } = require("jest-expo/jest-preset");

// These publish ES modules to React Native's export condition, which is the one Jest
// resolves here, so they need transforming like the packages the preset already allows.
// eventsource-parser publishes only ES modules; it reads the tutor's streamed reply.
const ES_MODULE_PACKAGES = "(?:react-redux|@reduxjs/toolkit|immer|reselect|redux|redux-thunk|axios|eventsource-parser)";

module.exports = {
  preset: "jest-expo",
  resolver: "<rootDir>/../../../packages/shared-mobile/jest/resolver.js",
  setupFiles: [
    "<rootDir>/../../../packages/shared-mobile/jest/animationFrame.js",
    "<rootDir>/../../../packages/shared-mobile/jest/reanimated.js",
    "<rootDir>/../../../packages/shared-mobile/jest/keyboardController.js",
    "<rootDir>/../../../packages/shared-mobile/jest/netinfo.js",
    "<rootDir>/../../../packages/shared-mobile/jest/errorReporting.js",
    "<rootDir>/../../../packages/shared-mobile/jest/safeAreaInsets.js",
    "<rootDir>/../../../packages/shared-mobile/jest/webview.js",
  ],
  setupFilesAfterEnv: [
    "<rootDir>/../../../packages/shared-mobile/test-support/flushTimersAfterEach.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetStoresAfterAll.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetMockKeyboardBeforeEach.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetFontScaleBeforeEach.ts",
    "<rootDir>/test-support/appInForeground.ts",
  ],
  // The preset turns this on, which would pass a project whose tests all went missing.
  passWithNoTests: false,
  // The first test in each file also pays for loading React Native, which is slow on CI.
  testTimeout: 30000,
  // The phone's speech recognizer has no native module under Jest: tests get the fake, set up per test.
  moduleNameMapper: { "^expo-speech-recognition$": "<rootDir>/test-support/fakeSpeechRecognition.ts" },
  testMatch: ["<rootDir>/__tests__/**/*.test.{ts,tsx}"],
  transformIgnorePatterns: transformIgnorePatterns.map((pattern) =>
    pattern.replace("/node_modules/(?!", `/node_modules/(?!${ES_MODULE_PACKAGES}/|`),
  ),
};
