// The WoW code the phone app will share: nothing here may need a browser or a website-only package.
// The website's side of it lives in `src/games/wow-forever/web/`.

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

const WEB_PACKAGE = "^(lucide-react|leaflet|react-leaflet|react-router|react-router-dom)(/|$)";
// The same pattern inside an esquery `/…/`.
const SELECTOR_PACKAGE = WEB_PACKAGE.replaceAll("/", "\\/");
const WEB_FOLDER = "^@/games/wow-forever/(web|components|pages)/";
const WEB_HOOK = `^@/games/wow-forever/hooks/(${WEBSITE_HOOKS.join("|")})$`;
const PACKAGE_MESSAGE = "Shared WoW code can't use a website-only package: put the code in web/, or name the thing and let each app draw it.";
const GLOBAL_MESSAGE = "Shared WoW code reaches the browser through the injected platform (lib/platform/), or belongs in web/.";

export const wowShareableCode = {
  files: SHARED_FOLDERS.map((folder) => `${ROOT}/${folder}/**/*.{ts,tsx}`),
  ignores: [`${ROOT}/**/__tests__/**`, ...WEBSITE_HOOKS.map((hook) => `${ROOT}/hooks/${hook}.ts`)],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          { regex: WEB_PACKAGE, message: PACKAGE_MESSAGE },
          { regex: "^@platform/ui/lib/safeStorage$", message: GLOBAL_MESSAGE },
          { regex: WEB_FOLDER, message: "Shared WoW code can't import the website's own modules." },
          { regex: WEB_HOOK, message: "Shared WoW code can't import a website-only hook (WEBSITE_HOOKS in eslint/wowShareableCode.js)." },
        ],
      },
    ],
    "no-restricted-globals": [
      "error",
      ...["window", "document", "localStorage", "sessionStorage"].map((name) => ({ name, message: GLOBAL_MESSAGE })),
    ],
    // `import("…")` and `typeof import("…")`, which no-restricted-imports doesn't see.
    "no-restricted-syntax": [
      "error",
      { selector: `ImportExpression > Literal[value=/${SELECTOR_PACKAGE}/]`, message: PACKAGE_MESSAGE },
      { selector: `TSImportType Literal[value=/${SELECTOR_PACKAGE}/]`, message: PACKAGE_MESSAGE },
    ],
  },
};
