/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { cacheRootFor } = require("../../metroCacheRoot") as { cacheRootFor: (root: string) => string };

describe("Metro cache root", () => {
  const made: string[] = [];
  const projectDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "metro-root-"));
    fs.writeFileSync(path.join(dir, "package.json"), '{"name":"x"}');
    made.push(dir);
    return dir;
  };
  afterAll(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

  it("gives two checkouts different cache directories", () => {
    expect(cacheRootFor(projectDir())).not.toBe(cacheRootFor(projectDir()));
  });

  it("gives the same checkout the same directory, through a symlink too", () => {
    const dir = projectDir();
    const link = `${dir}-link`;
    fs.symlinkSync(dir, link);
    made.push(link);
    expect(cacheRootFor(link)).toBe(cacheRootFor(dir));
  });

  it("keeps the cache out of the shared default folder", () => {
    expect(cacheRootFor(projectDir())).not.toBe(path.join(os.tmpdir(), "metro-cache"));
  });
});
