import { describe, expect, it } from "vitest";
import { packagesLoadError } from "@/lib/packagesLoadError";

describe("packagesLoadError", () => {
  it("is null when nothing failed", () => {
    expect(packagesLoadError({ games: false, maps: false, packages: false })).toBeNull();
  });

  it("names one, two or three failures in page order", () => {
    expect(packagesLoadError({ games: false, maps: true, packages: false })).toBe("Couldn't load this game's maps.");
    expect(packagesLoadError({ games: true, maps: false, packages: true })).toBe("Couldn't load games or packages.");
    expect(packagesLoadError({ games: true, maps: true, packages: true })).toBe(
      "Couldn't load games, this game's maps or packages.",
    );
  });
});
