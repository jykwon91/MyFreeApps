/** The saved character slug lives in the player settings and survives other settings changing. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { PLAYER_SETTINGS_STORAGE_KEY, parsePlayerSettings, usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";

const STORED = { faction: "A", classId: "warlock", zoneId: null, level: 37, position: null, characterSlug: "test-character" };

describe("player settings character slug", () => {
  beforeEach(() => window.localStorage.setItem(PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify(STORED)));
  afterEach(() => window.localStorage.clear());

  it("is read back from storage", () => {
    expect(parsePlayerSettings(STORED)?.characterSlug).toBe("test-character");
    const { result } = renderHook(() => usePlayerSettings());
    expect(result.current[0].characterSlug).toBe("test-character");
  });

  it("is kept when another setting changes", () => {
    const { result } = renderHook(() => usePlayerSettings());
    act(() => result.current[1]({ faction: "H" }));
    expect(result.current[0]).toMatchObject({ faction: "H", characterSlug: "test-character" });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}").characterSlug).toBe("test-character");
  });

  it("is cleared only when asked", () => {
    const { result } = renderHook(() => usePlayerSettings());
    act(() => result.current[1]({ characterSlug: null }));
    expect(result.current[0].characterSlug).toBeNull();
  });
});
