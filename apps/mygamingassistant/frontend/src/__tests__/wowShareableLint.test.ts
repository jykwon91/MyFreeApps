/**
 * The lint rule that keeps the WoW code shareable with the phone app (`eslint/wowShareableCode.js`):
 * it must fire in the shared folders and hooks, and leave the website's own code alone.
 */
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const WOW = "src/games/wow-forever";
const RULES = new Set(["no-restricted-imports", "no-restricted-globals", "no-restricted-syntax"]);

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
];

describe("shared WoW code lint rule", () => {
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
