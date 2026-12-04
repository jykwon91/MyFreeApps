/** The lint rule that keeps this package loadable by the website and the phone app (`eslint/platformNeutral.js`). */
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const FILE = "src/wow/lib/example.ts";
const RULES = new Set(["no-restricted-imports", "no-restricted-globals", "no-restricted-properties", "no-restricted-syntax"]);

const eslint = new ESLint();

async function brokenRules(code: string, filePath = FILE): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.flatMap((m) => (m.ruleId !== null && RULES.has(m.ruleId) ? [m.ruleId] : []));
}

const BANNED: readonly [string, string][] = [
  ...[
    "lucide-react",
    "leaflet",
    "react-router-dom",
    "react-dom",
    "react-native",
    "expo-file-system",
    "@dnd-kit/core",
    "@floating-ui/react-dom",
    "@platform/ui",
    "@platform/ui/lib/safeStorage",
    "@platform/mobile",
    "node:fs",
    "@/lib/store",
    "@/games/wow-forever/web/shareOrigin",
    "../../../../frontend/src/lib/api",
    "../data/items/items.json?url",
    "../../addon/MGAHub/MGAHub.lua?raw",
  ].map((specifier): [string, string] => [`import x from "${specifier}";\nexport const y = x;`, "no-restricted-imports"]),
  ['export const load = () => import("leaflet");', "no-restricted-syntax"],
  ['export const load = () => import("../data/items/items.json?url");', "no-restricted-syntax"],
  ['export type L = typeof import("leaflet");', "no-restricted-syntax"],
  ["export const key = import.meta.env.VITE_KEY;", "no-restricted-syntax"],
  ...[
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
  ].map((name): [string, string] => [`export const get = () => ${name};`, "no-restricted-globals"]),
  ["export const w = () => globalThis.window;", "no-restricted-properties"],
  ['export const s = () => globalThis["localStorage"];', "no-restricted-properties"],
  ["export const { navigator: agent } = globalThis;", "no-restricted-properties"],
];

describe("shared code lint rule", () => {
  it("allows shared modules, local names that shadow a browser global, and other globalThis members", async () => {
    const code = [
      'import { MAP_PARAM } from "../data/worldMap/mapUrlParams";',
      'import { baseApi } from "@platform/core/store/baseApi";',
      'export const load = () => import("./pages/00.json");',
      "export const read = (location: string, history: string[]) => [MAP_PARAM, baseApi, location, ...history, globalThis.Math.PI];",
    ].join("\n");
    expect(await brokenRules(code)).toEqual([]);
  }, 30_000);

  it.each(BANNED)("rejects %s", async (code, rule) => {
    expect(await brokenRules(code)).toContain(rule);
  }, 30_000);

  it.each(["src/wow/api/example.ts", "src/wow/hooks/example.ts", "src/store/example.ts"])("covers %s", async (filePath) => {
    expect(await brokenRules("export const w = () => window;", filePath)).toEqual(["no-restricted-globals"]);
  }, 30_000);
});
