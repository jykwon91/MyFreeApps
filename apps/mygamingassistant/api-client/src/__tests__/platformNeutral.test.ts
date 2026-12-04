/**
 * This package has to load on the website and on React Native. `tsc --noEmit` (no DOM in `lib`)
 * rejects browser globals; this rejects what that can't see: imports of platform packages, Vite's
 * own syntax, a tsconfig that quietly lets the DOM back in, and a module that needs a window or a
 * configured platform just to load.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGE_ROOT = join(SRC, "..");

const IMPORT_SPECIFIER = /(?:\bfrom\s+|\bimport\s+|\bimport\(\s*|\brequire\(\s*)["']([^"'\n]+)["']/g;
const FORBIDDEN_IMPORT =
  /^(react-dom|react-native|expo|@react-native|@expo|@platform\/ui|@platform\/mobile|lucide-react|leaflet|react-leaflet|react-router|react-router-dom|@dnd-kit|@floating-ui)(\/|-|$)|^node:|^@\/|\?(raw|url|inline|worker)\b/;
const VITE_ONLY = /\bimport\.meta\b/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

/** The code without its comments, which may mention what the code must not do. */
function codeOf(path: string): string {
  return readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
}

const FILES = sourceFiles(SRC);

describe("the api-client package stays platform-neutral", () => {
  it("has source files to check", () => {
    expect(FILES.length).toBeGreaterThan(1000);
  });

  it("imports no platform-specific package, app module or Vite query", () => {
    const offenders = FILES.flatMap((path) =>
      [...codeOf(path).matchAll(IMPORT_SPECIFIER)]
        .map((match) => match[1])
        .filter((specifier) => FORBIDDEN_IMPORT.test(specifier))
        .map((specifier) => `${path}: ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("uses no Vite-only syntax", () => {
    expect(FILES.filter((path) => VITE_ONLY.test(codeOf(path)))).toEqual([]);
  });

  it("typechecks without the DOM library", () => {
    const { compilerOptions } = JSON.parse(readFileSync(join(PACKAGE_ROOT, "tsconfig.json"), "utf8"));
    expect(compilerOptions.lib.map((lib: string) => lib.toLowerCase())).toEqual(["es2020"]);
    expect(compilerOptions.types).toEqual([]);
  });

  it("loads every WoW module with no window and no configured platform", async () => {
    expect("window" in globalThis).toBe(false);
    const failures: string[] = [];
    for (const path of FILES.filter((file) => file.startsWith(join(SRC, "wow")))) {
      await import(/* @vite-ignore */ pathToFileURL(path).href).catch((error: unknown) => failures.push(`${path}: ${String(error)}`));
    }
    expect(failures).toEqual([]);
  }, 120_000);
});
