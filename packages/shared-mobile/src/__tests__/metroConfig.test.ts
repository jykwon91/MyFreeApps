/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const getMetroConfig = require("../../metro") as ((root: string) => { cacheStores: { _root: string }[] }) & {
  cacheRootFor: (root: string) => string;
};

describe("shared Metro config", () => {
  const made: string[] = [];
  const projectDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "metro-root-"));
    fs.writeFileSync(path.join(dir, "package.json"), '{"name":"x"}');
    made.push(dir);
    return dir;
  };
  afterAll(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

  it("gives two checkouts different cache directories", () => {
    expect(getMetroConfig.cacheRootFor(projectDir())).not.toBe(getMetroConfig.cacheRootFor(projectDir()));
  });

  it("gives the same checkout the same directory, through a symlink too", () => {
    const dir = projectDir();
    const link = `${dir}-link`;
    fs.symlinkSync(dir, link);
    made.push(link);
    expect(getMetroConfig.cacheRootFor(link)).toBe(getMetroConfig.cacheRootFor(dir));
  });

  it("keeps the cache out of the shared default folder", () => {
    expect(getMetroConfig.cacheRootFor(projectDir())).not.toBe(path.join(os.tmpdir(), "metro-cache"));
  });
});
