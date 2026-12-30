require("../../../packages/shared-core/test-support/pinTestEnvironment.cjs");
const path = require("path");
const { transformIgnorePatterns } = require("jest-expo/jest-preset");

// Wherever npm installed it: the package's main entry is its CommonJS build.
const LUCIDE_CJS_DIR = path.dirname(require.resolve("lucide-react-native"));

// West of UTC, where a date read as UTC midnight shows as the day before. Set here so every worker starts in it:
// changing process.env.TZ inside a test has no effect.
process.env.TZ = "America/Los_Angeles";

// These publish ES modules to React Native's export condition, which is the one Jest
// resolves here, so they need transforming like the packages the preset already allows.
const ES_MODULE_PACKAGES = "(?:react-redux|@reduxjs/toolkit|immer|reselect|redux|redux-thunk|axios)";

module.exports = {
  preset: "jest-expo",
  resolver: "<rootDir>/../../../packages/shared-mobile/jest/resolver.js",
  // lucide-react-native's per-icon entry points resolve to ES modules (.mjs), which the preset doesn't transform;
  // the package ships the same icons as CommonJS.
  moduleNameMapper: { "^lucide-react-native/icons/(.*)$": `${LUCIDE_CJS_DIR}/icons/$1.js` },
  setupFiles: [
    "<rootDir>/test-support/setApiBaseUrl.ts",
    "<rootDir>/../../../packages/shared-mobile/jest/animationFrame.js",
    "<rootDir>/../../../packages/shared-mobile/jest/reanimated.js",
    "<rootDir>/../../../packages/shared-mobile/jest/keyboardController.js",
    "<rootDir>/../../../packages/shared-mobile/jest/netinfo.js",
    "<rootDir>/../../../packages/shared-mobile/jest/safeAreaInsets.js",
    "<rootDir>/../../../packages/shared-mobile/jest/webview.js",
    "<rootDir>/../../../packages/shared-mobile/jest/errorReporting.js",
    // The World Map's gestures, driven in tests with fireGestureHandler.
    "react-native-gesture-handler/jestSetup.js",
  ],
  setupFilesAfterEnv: [
    "<rootDir>/test-support/mockExpoVideo.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/flushTimersAfterEach.ts",
    // After the screens are unmounted and the timers flushed: what they still ask for counts.
    "<rootDir>/test-support/failOnUnmockedFetch.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetStoresAfterAll.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetMockKeyboardBeforeEach.ts",
    "<rootDir>/../../../packages/shared-mobile/test-support/resetFontScaleBeforeEach.ts",
  ],
  // The preset turns this on, which would pass a project whose tests all went missing.
  passWithNoTests: false,
  // The first test in each file also pays for loading React Native, which is slow on CI.
  testTimeout: 30000,
  testMatch: ["<rootDir>/__tests__/**/*.test.{ts,tsx}"],
  transformIgnorePatterns: transformIgnorePatterns.map((pattern) =>
    pattern.replace("/node_modules/(?!", `/node_modules/(?!${ES_MODULE_PACKAGES}/|`),
  ),
};
