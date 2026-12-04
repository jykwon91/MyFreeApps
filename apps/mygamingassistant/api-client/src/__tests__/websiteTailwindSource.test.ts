/**
 * Some of this package's data holds class names the website draws with, and the website's Tailwind
 * only emits the ones in folders its stylesheet names. Without this line those styles silently vanish.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STYLESHEET = join(dirname(fileURLToPath(import.meta.url)), "../../../frontend/src/index.css");

describe("the website's stylesheet", () => {
  it("scans this package's WoW code for class names", () => {
    expect(readFileSync(STYLESHEET, "utf8")).toContain('@source "../../api-client/src/wow";');
  });
});
