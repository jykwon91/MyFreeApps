// Keeps this package loadable by both the website (Vite) and the phone app (Metro, Hermes).
// `tsc` (no DOM in `lib`, only src/globals.d.ts) rejects most browser APIs; this says why, and catches
// what that can't: website-only packages, Vite's own syntax and imports that reach into an app.

const BROWSER_GLOBALS = [
  "window",
  "self",
  "document",
  "localStorage",
  "sessionStorage",
  "navigator",
  "location",
  "history",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "matchMedia",
  "ResizeObserver",
  "IntersectionObserver",
  "getComputedStyle",
];

const PACKAGE_MESSAGE = "Shared code can't use a website-only or phone-only package: put the code in the app, or name the thing and let each app draw it.";
const GLOBAL_MESSAGE = "Shared code reaches the app it runs in through the injected platform (src/wow/lib/platform/).";
const APP_MESSAGE = "Shared code can't import an app's own modules.";
const VITE_MESSAGE = "Metro can't read Vite syntax: load data with a plain import(), or have the app hand it over through the platform.";

const BANNED_IMPORTS = [
  {
    regex: "^(lucide-react|leaflet|react-leaflet|react-router|react-router-dom|react-dom|react-native|expo|@dnd-kit|@floating-ui|@expo|@react-native|@platform/ui|@platform/mobile)(/|-|$)",
    message: PACKAGE_MESSAGE,
  },
  { regex: "^node:", message: PACKAGE_MESSAGE },
  { regex: "^@/", message: APP_MESSAGE },
  { regex: "^(\\.\\./)+(.*/)?(frontend|mobile|desktop)/", message: APP_MESSAGE },
  { regex: "\\?(raw|url|inline|worker)\\b", message: VITE_MESSAGE },
];

// `import("…")` and `typeof import("…")`, which no-restricted-imports doesn't see.
const BANNED_DYNAMIC_IMPORTS = BANNED_IMPORTS.flatMap(({ regex, message }) => {
  // The same pattern inside an esquery `/…/`.
  const pattern = regex.replaceAll("/", "\\/");
  return [
    { selector: `ImportExpression > Literal[value=/${pattern}/]`, message },
    { selector: `TSImportType Literal[value=/${pattern}/]`, message },
  ];
});

export const platformNeutral = {
  files: ["src/**/*.{ts,tsx}"],
  ignores: ["src/__tests__/**"],
  rules: {
    "no-restricted-imports": ["error", { patterns: BANNED_IMPORTS }],
    "no-restricted-globals": ["error", ...BROWSER_GLOBALS.map((name) => ({ name, message: GLOBAL_MESSAGE }))],
    // The same globals reached as `globalThis.window`.
    "no-restricted-properties": [
      "error",
      ...BROWSER_GLOBALS.map((property) => ({ object: "globalThis", property, message: GLOBAL_MESSAGE })),
    ],
    "no-restricted-syntax": [
      "error",
      { selector: "MetaProperty[meta.name='import']", message: VITE_MESSAGE },
      ...BANNED_DYNAMIC_IMPORTS,
    ],
  },
};
