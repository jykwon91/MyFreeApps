/**
 * The inline theme-bootstrap script every app's index.html carries
 * (infra/templates/theme-bootstrap.js). It runs before React, so it must apply
 * the saved theme and must not throw where the browser blocks Web Storage.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SOURCE = readFileSync(
  resolve(__dirname, "../../../../infra/templates/theme-bootstrap.js"),
  "utf-8",
);

function runBootstrap(): void {
  new Function(SOURCE)();
}

function stubSystemPrefersDark(prefersDark: boolean): void {
  vi.stubGlobal("matchMedia", () => ({ matches: prefersDark }));
}

describe("theme bootstrap script", () => {
  beforeEach(() => {
    document.documentElement.classList.remove("dark");
    localStorage.clear();
    stubSystemPrefersDark(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("applies a saved dark theme", () => {
    localStorage.setItem("v1_theme", "dark");
    runBootstrap();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("lets a saved light theme beat a dark system preference", () => {
    stubSystemPrefersDark(true);
    localStorage.setItem("v1_theme", "light");
    runBootstrap();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("follows the system when nothing is saved", () => {
    stubSystemPrefersDark(true);
    runBootstrap();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("does not throw when storage is blocked, and still follows the system", () => {
    stubSystemPrefersDark(true);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    expect(runBootstrap).not.toThrow();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
