/** The saved faction, class and level follow the selected character as Blizzard's answer is refreshed. */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useFollowSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useFollowSelectedCharacter";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";

const mockQuery = vi.fn();
vi.mock("@mygamingassistant/api-client/wow/api/wowCharacterApi", () => ({
  useGetCharacterQuery: (slug: unknown, opts: unknown) => mockQuery(slug, opts),
}));

const character = (level: number) =>
  ({ slug: "test-character", name: "Test", surname: "Character", level, race: "Gnome", class_id: 9, class_name: "Warlock", faction: "alliance" }) as unknown as CharacterResponse;
const settings = () => JSON.parse(window.localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}");

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(
    PLAYER_SETTINGS_STORAGE_KEY,
    JSON.stringify({ faction: "A", classId: "warlock", zoneId: null, level: 37, position: null, characterSlug: "test-character" }),
  );
  mockQuery.mockReturnValue({ data: character(37) });
});

describe("following the selected character", () => {
  it("takes the new level when a refetch brings one", () => {
    const { rerender } = renderHook(() => useFollowSelectedCharacter());
    expect(settings().level).toBe(37);
    mockQuery.mockReturnValue({ data: character(38) });
    act(() => rerender());
    expect(settings().level).toBe(38);
  });

  it("keeps a level typed over the character's through a refetch", () => {
    window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["level"]));
    const { rerender } = renderHook(() => useFollowSelectedCharacter());
    mockQuery.mockReturnValue({ data: character(38) });
    act(() => rerender());
    expect(settings().level).toBe(37);
  });
});
