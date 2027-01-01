/** Stopping the use of a character for MGA's pages, and forgetting a looked-up name, on the character page. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import {
  PLAYER_OVERRIDES_STORAGE_KEY,
  PLAYER_SETTINGS_STORAGE_KEY,
  stopUsingSelectedCharacter,
  usePlayerSettings,
} from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { characterUse } from "@mygamingassistant/api-client/wow/lib/character/characterUse";
import { isLookupOnly, withLookupOnly } from "@mygamingassistant/api-client/wow/lib/character/lookupOnlyState";
import { withoutRecentCharacter, withRecentCharacterAt } from "@mygamingassistant/api-client/wow/lib/character/recentCharacters";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import WowCharacterPage from "@/games/wow-forever/pages/WowCharacterPage";

const mockQuery = vi.fn();
vi.mock("@mygamingassistant/api-client/wow/api/wowCharacterApi", () => ({
  useGetCharacterQuery: (slug: string, opts: { skip: boolean }) => mockQuery(slug, opts),
}));

const CHARACTER = {
  slug: "test-character", name: "Test", surname: "Character", level: 37, race: "Gnome", class_id: 9, class_name: "Warlock",
  gender: "Female", faction: "alliance", guild: null, guild_slug: null, ruleset: "PvP", equipped_item_level: 28,
  last_login: null, has_render: false, items: [], stats: null, talents: null, professions: { primaries: [], secondaries: [] },
  reputations: [], pvp: null, collections: { mounts: [], pets: [] }, dungeons: { runs: 0, dungeons: [] },
} as unknown as CharacterResponse;

const saveSettings = (patch: Record<string, unknown>) =>
  window.localStorage.setItem(
    PLAYER_SETTINGS_STORAGE_KEY,
    JSON.stringify({ faction: "H", classId: "mage", zoneId: null, level: 22, position: null, characterSlug: null, ...patch }),
  );
const settings = () => JSON.parse(window.localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}");
const recent = () => JSON.parse(window.localStorage.getItem(RECENT_CHARACTERS_STORAGE_KEY) ?? "[]");

function LocationProbe() {
  return <span data-testid="location">{useLocation().pathname}</span>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/wow-forever/character" element={<WowCharacterPage />} />
        <Route path="/wow-forever/character/:slug" element={<WowCharacterPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  mockQuery.mockReturnValue({ data: CHARACTER, error: undefined, isFetching: false });
});
afterEach(() => vi.clearAllMocks());

describe("stopping the use of a character", () => {
  it("keeps the saved faction, class and level, and drops the character and what was typed over it", () => {
    saveSettings({ characterSlug: "test-character" });
    window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["level"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText(CHARACTER_COPY.stopUsingNote)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(settings()).toMatchObject({ characterSlug: null, faction: "H", classId: "mage", level: 22 });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]")).toEqual([]);
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).not.toBeInTheDocument();
  });

  it("is offered only for the character in use", () => {
    saveSettings({ characterSlug: "ada-vale" });
    renderAt("/wow-forever/character/test-character");
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).not.toBeInTheDocument();
  });

  it("can be undone: the character is selected again with what was typed over its values", () => {
    saveSettings({ characterSlug: "test-character" });
    window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["classId", "level"]));
    let undo = () => {};
    act(() => {
      undo = stopUsingSelectedCharacter();
    });
    expect(settings()).toMatchObject({ characterSlug: null, level: 22 });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]")).toEqual([]);
    act(() => undo());
    expect(settings()).toMatchObject({ characterSlug: "test-character", level: 22, classId: "mage" });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]")).toEqual(["classId", "level"]);
  });

  describe("undoing it", () => {
    const overridesNow = () => JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]");
    function stopped() {
      saveSettings({ characterSlug: "test-character", faction: "A", classId: "warlock", level: 20 });
      window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["level"]));
      let undo = () => {};
      act(() => {
        undo = stopUsingSelectedCharacter();
      });
      return undo;
    }

    it("does nothing once the character is used again, which would otherwise end 'changed' with equal values", () => {
      const undo = stopped();
      const { result } = renderHook(() => usePlayerSettings());
      act(() => result.current[1]({ faction: "A", classId: "warlock", level: 37, characterSlug: "test-character" }));
      act(() => undo());
      expect(settings()).toMatchObject({ characterSlug: "test-character", level: 37 });
      expect(overridesNow()).toEqual([]);
    });

    it("does nothing once another character is used, whose values the old list would claim", () => {
      const undo = stopped();
      const { result } = renderHook(() => usePlayerSettings());
      act(() => result.current[1]({ faction: "H", classId: "mage", level: 12, characterSlug: "ada-vale" }));
      act(() => undo());
      expect(settings()).toMatchObject({ characterSlug: "ada-vale", level: 12, faction: "H" });
      expect(overridesNow()).toEqual([]);
    });

    it("does nothing once a level was typed while no character was in use", () => {
      const undo = stopped();
      const { result } = renderHook(() => usePlayerSettings());
      act(() => result.current[1]({ level: 44 }));
      act(() => undo());
      expect(settings()).toMatchObject({ characterSlug: null, level: 44 });
      expect(overridesNow()).toEqual([]);
    });

    it("puts back the values the character had when it was stopped, whatever a zone change did since", () => {
      const undo = stopped();
      const { result } = renderHook(() => usePlayerSettings());
      act(() => result.current[1]({ zoneId: 5 }));
      act(() => undo());
      expect(settings()).toMatchObject({ characterSlug: "test-character", level: 20, zoneId: 5 });
      expect(overridesNow()).toEqual(["level"]);
    });
  });

  it("is not offered where Blizzard failed for a reason that could pass", () => {
    mockQuery.mockReturnValue({ data: undefined, error: { status: 502, data: {} }, isFetching: false });
    saveSettings({ characterSlug: "test-character" });
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["test-character"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("character-keep")).not.toBeInTheDocument();
  });
});

describe("the header's use button", () => {
  it("offers using a character MGA's pages don't use, though their values match", () => {
    saveSettings({ characterSlug: null, faction: "A", classId: "warlock", level: 37 });
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("button", { name: CHARACTER_COPY.useForPages })).toBeEnabled();
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).not.toBeInTheDocument();
  });

  it("says the pages use the character once they do, beside the way to stop", () => {
    saveSettings({ characterSlug: "test-character", faction: "A", classId: "warlock", level: 37 });
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("button", { name: CHARACTER_COPY.usedByPages })).toBeDisabled();
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.useForPages })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).toBeInTheDocument();
  });

  it("offers the character's values back, instead of using it, once typed over", () => {
    saveSettings({ characterSlug: "test-character", faction: "A", classId: "warlock", level: 20 });
    window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["level"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.useForPages })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") }));
    expect(settings()).toMatchObject({ characterSlug: "test-character", level: 37 });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]")).toEqual([]);
    expect(screen.getByRole("button", { name: CHARACTER_COPY.usedByPages })).toBeDisabled();
  });

  it("reads how the pages stand to a character from the slug and what was typed over", () => {
    expect(characterUse(false, false)).toBe("unused");
    expect(characterUse(false, true)).toBe("unused");
    expect(characterUse(true, false)).toBe("used");
    expect(characterUse(true, true)).toBe("changed");
  });
});

describe("forgetting a name", () => {
  it("takes it off the list and leaves its page for the bare lookup, without opening another name", () => {
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["test-character", "ada-vale"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText(CHARACTER_COPY.forgetNote)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Test Character") }));
    expect(recent()).toEqual(["ada-vale"]);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/wow-forever\/character$/);
  });

  it("is not offered while MGA's pages use the character", () => {
    saveSettings({ characterSlug: "test-character" });
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["test-character"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.queryByRole("button", { name: /^Forget / })).not.toBeInTheDocument();
  });

  it("puts a name back where it was, keeping all five", () => {
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["aa-aa", "bb-bb", "cc-cc", "dd-dd", "ee-ee"]));
    const { result } = renderHook(() => useRecentCharacters());
    let undo = () => {};
    act(() => {
      undo = result.current[2]("cc-cc");
    });
    expect(recent()).toEqual(["aa-aa", "bb-bb", "dd-dd", "ee-ee"]);
    act(() => undo());
    expect(recent()).toEqual(["aa-aa", "bb-bb", "cc-cc", "dd-dd", "ee-ee"]);
  });

  it("puts a name back at the end when the list has shrunk past where it was, and never past the cap", () => {
    expect(withRecentCharacterAt(["aa-aa"], "zz-zz", 4)).toEqual(["aa-aa", "zz-zz"]);
    expect(withRecentCharacterAt(["aa-aa", "bb-bb", "cc-cc", "dd-dd", "ee-ee"], "zz-zz", 0)).toEqual(["zz-zz", "aa-aa", "bb-bb", "cc-cc", "dd-dd"]);
  });

  it("asks the bare page to stay bare, keeping what else the visit carried", () => {
    expect(isLookupOnly(withLookupOnly({ backTo: "/wow-forever/guild", backLabel: "Guild" }))).toBe(true);
    expect(withLookupOnly({ backTo: "/wow-forever/guild" })).toMatchObject({ backTo: "/wow-forever/guild" });
    expect(isLookupOnly(null)).toBe(false);
    expect(isLookupOnly({ lookupOnly: "yes" })).toBe(false);
  });

  it("is offered for a name Blizzard no longer has, with stopping its use", () => {
    mockQuery.mockReturnValue({ data: undefined, error: { status: 404, data: {} }, isFetching: false });
    saveSettings({ characterSlug: "test-character" });
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["test-character"]));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("alert")).toHaveTextContent(/no character by that name/i);
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(settings()).toMatchObject({ characterSlug: null });
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Test Character") }));
    expect(recent()).toEqual([]);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/wow-forever\/character$/);
  });

  it("is not offered for a name that isn't on the list, which a page Blizzard doesn't know never adds", () => {
    mockQuery.mockReturnValue({ data: undefined, error: { status: 404, data: {} }, isFetching: false });
    renderAt("/wow-forever/character/nobody-here");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Forget / })).not.toBeInTheDocument();
  });

  it("leaves the other names alone", () => {
    expect(withoutRecentCharacter(["a-b", "c-d"], "x-y")).toEqual(["a-b", "c-d"]);
    expect(withoutRecentCharacter(["a-b", "c-d"], "a-b")).toEqual(["c-d"]);
  });
});
