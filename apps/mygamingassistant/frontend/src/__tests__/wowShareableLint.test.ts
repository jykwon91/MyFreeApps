/**
 * The lint rule that keeps the WoW code shareable with the phone app (`eslint/wowShareableCode.js`):
 * it must fire in the shared folders and hooks, and leave the website's own code alone.
 */
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const WOW = "src/games/wow-forever";
const RULES = new Set(["no-restricted-imports", "no-restricted-globals", "no-restricted-properties", "no-restricted-syntax"]);

const eslint = new ESLint();

async function brokenRules(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.flatMap((m) => (m.ruleId !== null && RULES.has(m.ruleId) ? [m.ruleId] : []));
}

const BANNED: readonly [string, string][] = [
  ['import { Flag } from "lucide-react";\nexport const icon = Flag;', "no-restricted-imports"],
  ['import type { LucideIcon } from "lucide-react";\nexport type Icon = LucideIcon;', "no-restricted-imports"],
  ['import type { Map } from "leaflet";\nexport type M = Map;', "no-restricted-imports"],
  ['import { useNavigate } from "react-router-dom";\nexport const go = useNavigate;', "no-restricted-imports"],
  ['import { readSessionStorage } from "@platform/ui/lib/safeStorage";\nexport const read = readSessionStorage;', "no-restricted-imports"],
  ['import { shareOrigin } from "@/games/wow-forever/web/shareOrigin";\nexport const origin = shareOrigin;', "no-restricted-imports"],
  ['import { useMapView } from "@/games/wow-forever/hooks/useMapView";\nexport const view = useMapView;', "no-restricted-imports"],
  ['export const load = () => import("leaflet");', "no-restricted-syntax"],
  ['export type L = typeof import("leaflet");', "no-restricted-syntax"],
  ["export const origin = () => window.location.origin;", "no-restricted-globals"],
  ["export const title = () => document.title;", "no-restricted-globals"],
  ['export const saved = () => localStorage.getItem("k");', "no-restricted-globals"],
  ['export const kept = () => sessionStorage.getItem("k");', "no-restricted-globals"],
  ['import { x } from "../web/shareOrigin";\nexport const y = x;', "no-restricted-imports"],
  ['import { x } from "../../web/leaflet/loadLeaflet";\nexport const y = x;', "no-restricted-imports"],
  ['export * from "../components/shared/TabList";', "no-restricted-imports"],
  ['import { x } from "../../pages/WowGearPage";\nexport const y = x;', "no-restricted-imports"],
  ['import { wowForeverRoutes } from "@/games/wow-forever/routes";\nexport const r = wowForeverRoutes;', "no-restricted-imports"],
  ['import { wowForeverRoutes } from "../routes";\nexport const r = wowForeverRoutes;', "no-restricted-imports"],
  ['import { useMapView } from "../hooks/useMapView";\nexport const view = useMapView;', "no-restricted-imports"],
  ['export const load = () => import("../web/shareOrigin");', "no-restricted-syntax"],
  ['export type R = typeof import("@/games/wow-forever/routes");', "no-restricted-syntax"],
  ['import { useMapView } from "../hooks/useMapView.ts";\nexport const view = useMapView;', "no-restricted-imports"],
  ...[
    "self",
    "navigator",
    "location",
    "history",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "matchMedia",
    "ResizeObserver",
    "IntersectionObserver",
    "getComputedStyle",
  ].map((name): [string, string] => [`export const get = () => ${name};`, "no-restricted-globals"]),
  ["export const w = () => globalThis.window;", "no-restricted-properties"],
  ['export const s = () => globalThis["localStorage"];', "no-restricted-properties"],
  ["export const { navigator: agent } = globalThis;", "no-restricted-properties"],
];

describe("shared WoW code lint rule", () => {
  it("allows shared modules, local names that shadow a browser global, and other globalThis members", async () => {
    const code = [
      'import { MAP_PARAM } from "../data/worldMap/mapUrlParams";',
      'import page from "./pages/00.json";',
      "export const read = (location: string, history: string[]) => [MAP_PARAM, page, location, ...history, globalThis.Math.PI];",
    ].join("\n");
    expect(await brokenRules(code, `${WOW}/lib/example.ts`)).toEqual([]);
  }, 30_000);

  it.each(BANNED)("rejects %s", async (code, rule) => {
    expect(await brokenRules(code, `${WOW}/lib/example.ts`)).toContain(rule);
  }, 30_000);

  it.each(["api", "crafting", "data", "food", "gathering", "gear", "gold", "hooks", "lib", "parsing", "prices", "scoring", "types", "worldMap"])(
    "covers %s/",
    async (folder) => {
      expect(await brokenRules("export const w = () => window;", `${WOW}/${folder}/example.ts`)).toEqual(["no-restricted-globals"]);
    },
    30_000,
  );

  it.each([`${WOW}/web/example.ts`, `${WOW}/components/example.tsx`, `${WOW}/hooks/useMapViewer.ts`])(
    "leaves the website's own %s alone",
    async (filePath) => {
      expect(await brokenRules('import "leaflet";\nexport const w = () => window;', filePath)).toEqual([]);
    },
    30_000,
  );
});
