import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const SRC = join(__dirname, "..", "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const USES_NO_SOURCE_TAG = /PROVENANCE\s*(\.\s*noSource|\[\s*["']noSource)|provenance\s*:\s*["']noSource["']/;

describe("No Forever source on the phone", () => {
  it("is only ever used through the shared tags: no phone file builds a noSource tag in any spelling", () => {
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(100);
    const users = files.filter((file) => USES_NO_SOURCE_TAG.test(readFileSync(file, "utf8")));
    expect(users).toEqual([]);
  });
});
