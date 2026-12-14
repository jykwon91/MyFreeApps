/** The lint rule (`eslint/noSourceTagGuard.js`) that keeps "No Forever source" tied to a checked Forever table. */
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { noSourceTagGuard } from "../../eslint/noSourceTagGuard.js";

const RULE = "mga-provenance/no-hand-built-no-source";
const app = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const BYPASSES: readonly [string, string][] = [
  ["member access", "export const t = { provenance: PROVENANCE.noSource };"],
  ["optional chaining", "export const t = { provenance: PROVENANCE?.noSource };"],
  ["non-null assertion", "export const t = PROVENANCE!.noSource;"],
  ["as-cast", "export const t = (PROVENANCE as Record<string, string>).noSource;"],
  ["computed string", 'export const t = PROVENANCE["noSource"];'],
  ["destructuring", "export const { noSource } = PROVENANCE;"],
  ["aliased destructuring", "export const { noSource: none } = PROVENANCE;"],
  ["quoted destructuring key", 'export const { "noSource": none } = PROVENANCE;'],
  ["typeof query", "export type T = typeof PROVENANCE.noSource;"],
  ["typed string", 'export const p: Provenance = "noSource";'],
  ["quoted object key", 'export const t = { "provenance": "noSource" };'],
  ["template literal", "export const p = `noSource`;"],
  ["template literal with a placeholder", "export const p = `${1}noSource`;"],
  ["string-literal type", 'export type P = "noSource";'],
  ["JSX attribute", 'export const x = <Tag provenance="noSource" />;'],
  ["JSX expression attribute", 'export const x = <Tag provenance={"noSource"} />;'],
  ["string concatenation", 'export const p = "no" + "Source";'],
  ["concatenation inside a key", 'export const t = PROVENANCE["no" + "Source"];'],
  ["template literal built from parts", 'export const p = `${"no"}${"Source"}`;'],
  ["template literal over a const", 'const a = "no"; export const p = `${a}Source`;'],
  ["alias constants joined", 'const a = "no"; const b = "Source"; export const p = a + b;'],
  ["chained alias constants", 'const a = "noS"; const b = a; export const p = b + "ource";'],
  ["concat call", 'export const p = "no".concat("Source");'],
  ["array join", 'export const p = ["no", "Source"].join("");'],
  ["alias of PROVENANCE", "const P = PROVENANCE; export const t = P.noSource;"],
  ["alias with a cast", "const P = PROVENANCE as Record<string, string>; export const t = P.classic;"],
  ["import alias", 'import { PROVENANCE as P } from "./provenance"; export const t = P.classic;'],
  ["spread of PROVENANCE", "export const all = { ...PROVENANCE };"],
  ["Object.values of PROVENANCE", "export const all = Object.values(PROVENANCE);"],
  ["Object.entries of PROVENANCE", "export const all = Object.entries(PROVENANCE);"],
  ["dynamic computed key", "export const t = PROVENANCE[key];"],
  ["re-export", 'export { PROVENANCE } from "./provenance";'],
  ["re-export under another name", 'export { PROVENANCE as P } from "./provenance";'],
  ["local export", "export { PROVENANCE };"],
  ["shorthand property", "export const bag = { PROVENANCE };"],
  ["passed as an argument", "export const t = pick(PROVENANCE);"],
  ["namespace import", 'import * as ns from "./provenance"; export const t = ns.PROVENANCE.noSource;'],
  ["namespace alias", 'import * as ns from "./provenance"; export const P = ns.PROVENANCE;'],
  ["computed namespace member", 'import * as ns from "./provenance"; export const t = ns["PROVENANCE"].noSource;'],
  ["computed namespace alias", 'import * as ns from "./provenance"; export const P = ns["PROVENANCE"];'],
  ["destructured out of a namespace", 'import * as ns from "./provenance"; export const { PROVENANCE: P } = ns;'],
  ["destructured out of a dynamic import", 'export const { PROVENANCE: P } = await import("./provenance");'],
  ["quoted destructuring of PROVENANCE out of a namespace", 'import * as ns from "./provenance"; export const { "PROVENANCE": P } = ns;'],
  ["computed destructuring of PROVENANCE", 'import * as ns from "./provenance"; export const { ["PROVENANCE"]: P } = ns;'],
  ["cast to Provenance", 'export const p = (x as Provenance);'],
  ["cast to ProvenanceTag", "export const t = { provenance: x } as ProvenanceTag;"],
  ["cast to NoSourceEvidence", "export const e = text as NoSourceEvidence;"],
  ["B4 cast through Parameters<>", "export const t = wide as Parameters<(t: ProvenanceTag) => void>[0];"],
  ["B5 cast to an indexed access", 'export const d = "made up" as NoSourceProvenanceTag["detail"];'],
  ["B6 cast through a renamed import", 'import type { NoSourceEvidence as Ev } from "../types/provenance/noSourceEvidence"; export const d = "x" as Ev;'],
  ["B8 cast to Exclude<>", "export const t = x as Exclude<ProvenanceTag, PlainProvenanceTag>;"],
  ["a cast to a union with the tag", "export const t = x as ProvenanceTag | null;"],
  ["a cast to an array of tags", "export const t = x as readonly ProvenanceTag[];"],
  ["importing the evidence brand", 'import type { NoSourceEvidence } from "../types/provenance/noSourceEvidence"; export type E = NoSourceEvidence;'],
  ["importing the no-source tag type", 'import type { NoSourceProvenanceTag } from "@x/api-client/wow/types/provenance/noSourceProvenanceTag"; export type T = NoSourceProvenanceTag;'],
  ["a type import() of the brand", 'export type E = import("../types/provenance/noSourceEvidence").NoSourceEvidence;'],
  ["a dynamic import of the brand module", 'export const m = await import("../types/provenance/noSourceEvidence");'],
  ["R3-1 cast through an alias of Exclude<>", 'type N = Exclude<ProvenanceTag, PlainProvenanceTag>; export const d = "x" as N["detail"];'],
  ["R3-2 cast to typeof a shared tag", 'export const d = "x" as typeof NO_SOURCE_LOOT_TAG.detail;'],
  ["as ReturnType<> in a file that mentions a tag", 'import { NO_SOURCE_LOOT_TAG } from "./x"; export const id = setTimeout(() => undefined, 1) as ReturnType<typeof setTimeout>;'],
  ["as never in a file that mentions a tag", 'import type { ProvenanceTag } from "./x"; export const n = JSON.parse("1") as never;'],
  ["R3-3 cast to never", 'export const t = { ...NO_SOURCE_LOOT_TAG, detail: "x" as never };'],
  ["cast to any", 'export const t = { ...NO_SOURCE_LOOT_TAG, detail: "x" as any };'],
  ["R3-4 a type predicate", "export function ok(v: unknown): v is ProvenanceTag { return true; }"],
  ["a type predicate over the no-source tag", "export function ok(v: unknown): v is NoSourceProvenanceTag { return true; }"],
  ["an assertion predicate", "export function ok(v: unknown): asserts v is ProvenanceTag {}"],
  ["R3-5 cast through ReturnType", 'export const d = "x" as ReturnType<typeof withNote>["detail"];'],
  ["R3-6 @ts-expect-error on a tag", '// @ts-expect-error because\nexport const t: ProvenanceTag = { provenance: "noSource" };'],
  ["@ts-ignore on a tag", '// @ts-ignore\nexport const t = NO_SOURCE_LOOT_TAG;'],
  ["typeof PROVENANCE", "export type T = keyof typeof PROVENANCE;"],
];

const FINE: readonly [string, string][] = [
  ["PLAN_NOTE_KIND.noSource", "export const k = PLAN_NOTE_KIND.noSource;"],
  ["RECIPES_TEXT.noSource", "export const k = RECIPES_TEXT.noSource;"],
  ["a noSource key", 'export const t = { noSource: "Where this recipe comes from isn\'t known yet." };'],
  ["noSourceText()", "export const k = noSourceText(1);"],
  ["destructuring another object", "export const { noSource } = PLAN_NOTE_KIND;"],
  ["PROVENANCE.classic", "export const t = { provenance: PROVENANCE.classic };"],
  ["a joined string that is not the name", 'export const p = "no" + "thing";'],
  ["a dynamic string", "export const p = prefix + suffix;"],
  ["PROVENANCE.client", "export const t = { provenance: PROVENANCE.client };"],
  ["PROVENANCE[\"classic\"]", 'export const t = PROVENANCE["classic"];'],
  ["a type from PROVENANCE", "export type T = typeof PROVENANCE.classic;"],
  ["an import", 'import { PROVENANCE } from "./provenance";'],
  ["as ReturnType<typeof setTimeout> in a file with no tag", "export const id = setTimeout(() => undefined, 1) as ReturnType<typeof setTimeout>;"],
  ["as never in a file with no tag", 'export const n = JSON.parse("1") as never;'],
  ["as any in a file with no tag", 'export const n = JSON.parse("1") as any;'],
  ["@ts-expect-error in a file with no tag", '// @ts-expect-error because\nexport const n: number = "x";'],
  ["an alias of Exclude<> over something else", "export type N = Exclude<string | number, number>;"],
  ["a type predicate over something else", "export function ok(v: unknown): v is string { return true; }"],
  ["a cast to a plain tag", "export const t = x as PlainProvenanceTag;"],
  ["a generic argument", "export const t = useState<ProvenanceTag | null>(null);"],
  ["a cast to something else", "export const p = x as const;"],
  ["a template with prose", "export const p = `a noSource note`;"],
  ["the shared tag", "export const t = NO_SOURCE_LOOT_TAG;"],
];

// The rule itself, on its own (no other config), so a fixture never depends on a package's tsconfig.
const rule = new ESLint({
  cwd: app("api-client"),
  overrideConfigFile: true,
  overrideConfig: [{ files: ["**/*.ts", "**/*.tsx"], languageOptions: { parser: tseslint.parser } }, ...noSourceTagGuard()],
});

async function flagged(code: string, filePath = "src/wow/lib/Example.tsx"): Promise<number> {
  const [result] = await rule.lintText(code, { filePath: `${app("api-client")}/${filePath}` });
  expect(result.messages.find((m) => m.fatal)?.message, "fixture must parse").toBeUndefined();
  return result.messages.filter((m) => m.ruleId === RULE).length;
}

describe("the No Forever source guard", () => {
  it.each(BYPASSES)("flags %s", async (_form, code) => {
    expect(await flagged(code)).toBeGreaterThan(0);
  });

  it("flags an angle-bracket cast", async () => {
    expect(await flagged("export const p = <Provenance>x;", "src/wow/lib/Example.ts")).toBeGreaterThan(0);
  });

  it.each(FINE)("leaves %s alone", async (_form, code) => {
    expect(await flagged(code)).toBe(0);
  });

  it.each(["src/wow/eslint/example.tsx", "src/e2e/example.tsx", "src/wow/lib/mobile/example.tsx"])("is on for %s", async (path) => {
    expect(await flagged("export const t = PROVENANCE.noSource;", path)).toBeGreaterThan(0);
  });

  it.each(["src/wow/lib/Example.test.tsx", "src/__tests__/example.tsx", "src/pages/__tests__/example.tsx", "e2e/mocked/example.tsx", "eslint/example.tsx"])(
    "is off for %s",
    async (path) => {
      expect(await flagged("export const t = PROVENANCE.noSource;", path)).toBe(0);
    },
  );
});

// Each package's own config must switch the rule on for shipped code, and off only where it should be.
describe.each([
  { name: "api-client", cwd: app("api-client"), shipped: "src/wow/lib/Example.ts", allowed: ["src/wow/data/provenance/noSourceTags.ts", "src/wow/types/goalPlanner/planNoteKind.ts"] },
  { name: "website", cwd: app("frontend"), shipped: "src/games/wow-forever/components/Example.tsx", allowed: [] },
  { name: "phone app", cwd: app("mobile"), shipped: "src/features/wow/Example.tsx", allowed: [] },
])("the $name lint config", ({ cwd, shipped, allowed }) => {
  const severity = async (file: string) => {
    const config = await new ESLint({ cwd }).calculateConfigForFile(`${cwd}/${file}`);
    return config?.rules?.[RULE]?.[0];
  };

  it("turns the rule on for shipped code", async () => {
    expect(await severity(shipped)).toBe(2);
  });

  it.each(allowed)("turns it off for %s", async (file) => {
    expect(await severity(file)).toBe(0);
  });
});
