/** The phone app's own lint config must keep the No Forever source guard on (the website's CI test doesn't run for phone-only changes). */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const APP_DIR = path.resolve(__dirname, "..");
const ESLINT_BIN = path.resolve(APP_DIR, "../../../node_modules/eslint/bin/eslint.js");
// Any shipped file that exists: the type-aware lint needs a path the project knows; its text is replaced by the fixture.
const SHIPPED_DIR = "src/constants";
const SHIPPED_NAME = readdirSync(path.join(APP_DIR, SHIPPED_DIR))
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts"))
  .sort()[0];
if (!SHIPPED_NAME) throw new Error(`${SHIPPED_DIR} has no .ts file for the lint fixture to borrow a path from: point SHIPPED_DIR at a folder that has one`);
const SHIPPED_FILE = `${SHIPPED_DIR}/${SHIPPED_NAME}`;
const RULE = "mga-provenance/no-hand-built-no-source";

function lint(code: string, file: string): { ruleId: string | null; message: string }[] {
  const run = spawnSync(process.execPath, [ESLINT_BIN, "--stdin", "--stdin-filename", file, "--format", "json"], {
    cwd: APP_DIR,
    input: code,
    encoding: "utf8",
  });
  const { messages } = (JSON.parse(run.stdout) as { messages: { ruleId: string | null; message: string; fatal?: boolean }[] }[])[0];
  const fatal = messages.find((m) => m.fatal);
  if (fatal) throw new Error(`the fixture did not lint: ${fatal.message}`);
  return messages;
}

describe("the phone app's lint config", () => {
  it("flags a hand-built No Forever source tag in shipped code", () => {
    const hits = lint("export const tag = { provenance: PROVENANCE.noSource };\n", SHIPPED_FILE);
    expect(hits.filter((m) => m.ruleId === RULE)).not.toHaveLength(0);
  });

  it("flags a cast to the tag type in shipped code", () => {
    const hits = lint("export const tag = { provenance: kind } as ProvenanceTag;\n", SHIPPED_FILE);
    expect(hits.filter((m) => m.ruleId === RULE)).not.toHaveLength(0);
  });

  it("leaves a plain tag alone", () => {
    const hits = lint("export const tag = { provenance: PROVENANCE.classic };\n", SHIPPED_FILE);
    expect(hits.filter((m) => m.ruleId === RULE)).toHaveLength(0);
  });
});
