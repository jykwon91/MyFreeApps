// Keeps the usual browser and website-only dependencies out of the WoW code the phone app will share.
// Passing this rule doesn't mean a file runs on a phone: the gaps it doesn't catch are listed in the
// "The WoW code is being shared with the phone app" bullet of `apps/mygamingassistant/CLAUDE.md`.
// The website's side of the code lives in `src/games/wow-forever/web/`.

const ROOT = "src/games/wow-forever";

const SHARED_FOLDERS = [
  "api",
  "crafting",
  "data",
  "food",
  "gathering",
  "gear",
  "gold",
  "hooks",
  "lib",
  "parsing",
  "prices",
  "scoring",
  "types",
  "worldMap",
];

// Hooks that drive the page (map, scrolling, address bar, routing, triage), or call one that does: they stay in the website.
// Every other hook is shared. Add a hook here only when its job is the page itself.
const WEBSITE_HOOKS = [
  "featureRequests/triage/useDelayedAction",
  "featureRequests/triage/useTriageActions",
  "featureRequests/triage/useTriageParams",
  "featureRequests/useFeatureBoard",
  "featureRequests/useHighlightedStory",
  "featureRequests/useRefetchOnFocus",
  "useDocumentTitle",
  "useGearSettings",
  "useHoverTooltip",
  "useLongPress",
  "useMapMarkTools",
  "useMapPressMenu",
  "useMapSelection",
  "useMapTheaterMode",
  "useMapView",
  "useMapViewer",
  "usePlannerToken",
  "usePlaystyle",
  "usePrefersReducedMotion",
  "useScrollToHash",
  "useScrollToHashOnLoad",
  "useSharedBisListLink",
  "useSharedMapView",
  "useTripPlanner",
];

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

const PACKAGE_MESSAGE = "Shared WoW code can't use a website-only package: put the code in web/, or name the thing and let each app draw it.";
const GLOBAL_MESSAGE = "Shared WoW code reaches the browser through the injected platform (lib/platform/), or belongs in web/.";
const MODULE_MESSAGE = "Shared WoW code can't import the website's own modules.";
const HOOK_MESSAGE = "Shared WoW code can't import a website-only hook (WEBSITE_HOOKS in eslint/wowShareableCode.js).";

const HOOK_PATHS = WEBSITE_HOOKS.join("|");
const HOOK_NAMES = WEBSITE_HOOKS.map((hook) => hook.split("/").at(-1)).join("|");

// Import paths shared code may not name, written as an alias or relative to the importing file.
const BANNED_IMPORTS = [
  { regex: "^(lucide-react|leaflet|react-leaflet|react-router|react-router-dom)(/|$)", message: PACKAGE_MESSAGE },
  { regex: "^@platform/ui/lib/safeStorage$", message: GLOBAL_MESSAGE },
  { regex: "^@/games/wow-forever/((web|components|pages)(/|$)|routes(\\.tsx)?$)", message: MODULE_MESSAGE },
  { regex: "^(\\.\\./)+((web|components|pages)(/|$)|routes(\\.tsx)?$)", message: MODULE_MESSAGE },
  { regex: `^@/games/wow-forever/hooks/(${HOOK_PATHS})(\\.tsx?)?$`, message: HOOK_MESSAGE },
  { regex: `^\\.{1,2}/(.*/)?(${HOOK_NAMES})(\\.tsx?)?$`, message: HOOK_MESSAGE },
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

export const wowShareableCode = {
  files: SHARED_FOLDERS.map((folder) => `${ROOT}/${folder}/**/*.{ts,tsx}`),
  ignores: [`${ROOT}/**/__tests__/**`, ...WEBSITE_HOOKS.map((hook) => `${ROOT}/hooks/${hook}.ts`)],
  rules: {
    "no-restricted-imports": ["error", { patterns: BANNED_IMPORTS }],
    "no-restricted-globals": ["error", ...BROWSER_GLOBALS.map((name) => ({ name, message: GLOBAL_MESSAGE }))],
    // The same globals reached as `globalThis.window`.
    "no-restricted-properties": [
      "error",
      ...BROWSER_GLOBALS.map((property) => ({ object: "globalThis", property, message: GLOBAL_MESSAGE })),
    ],
    "no-restricted-syntax": ["error", ...BANNED_DYNAMIC_IMPORTS],
  },
};
