/** Stopping the use of a character for MGA's pages, and forgetting a looked-up name, on the character page. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import {
  PLAYER_OVERRIDES_STORAGE_KEY,
  PLAYER_SETTINGS_STORAGE_KEY,
} from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { stopUsingCharacter } from "@mygamingassistant/api-client/wow/lib/character/stopUsingCharacter";
import { withoutRecentCharacter } from "@mygamingassistant/api-client/wow/lib/character/recentCharacters";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import WowCharacterPage from "@/games/wow-forever/pages/WowCharacterPage";

const mockQuery = vi.fn();
vi.mock("@mygamingassistant/api-client/wow/api/wowCharacterApi", () => ({
  useGetCharacterQuery: (slug: string, opts: { skip: boolean }) => mockQuery(slug, opts),
}));

const CHARACTER = {
  slug: "jason-kwon", name: "Jason", surname: "Kwon", level: 37, race: "Gnome", class_id: 9, class_name: "Warlock",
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
    saveSettings({ characterSlug: "jason-kwon" });
    window.localStorage.setItem(PLAYER_OVERRIDES_STORAGE_KEY, JSON.stringify(["level"]));
    renderAt("/wow-forever/character/jason-kwon");
    expect(screen.getByText(CHARACTER_COPY.stopUsingNote)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Jason Kwon") }));
    expect(settings()).toMatchObject({ characterSlug: null, faction: "H", classId: "mage", level: 22 });
    expect(JSON.parse(window.localStorage.getItem(PLAYER_OVERRIDES_STORAGE_KEY) ?? "[]")).toEqual([]);
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.stopUsing("Jason Kwon") })).not.toBeInTheDocument();
  });

  it("is offered only for the character in use", () => {
    saveSettings({ characterSlug: "ada-vale" });
    renderAt("/wow-forever/character/jason-kwon");
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.stopUsing("Jason Kwon") })).not.toBeInTheDocument();
  });

  it("is a change of the one field, whatever else is saved", () => {
    const update = vi.fn();
    stopUsingCharacter(update);
    expect(update).toHaveBeenCalledWith({ characterSlug: null });
  });
});

describe("forgetting a name", () => {
  it("takes it off the list and leaves its page, for the newest name left", () => {
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["jason-kwon", "ada-vale"]));
    renderAt("/wow-forever/character/jason-kwon");
    expect(screen.getByText(CHARACTER_COPY.forgetNote)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Jason Kwon") }));
    expect(recent()).toEqual(["ada-vale"]);
    expect(screen.getByTestId("location")).toHaveTextContent("/wow-forever/character/ada-vale");
  });

  it("is offered for a name Blizzard no longer has, with stopping its use", () => {
    mockQuery.mockReturnValue({ data: undefined, error: { status: 404, data: {} }, isFetching: false });
    saveSettings({ characterSlug: "jason-kwon" });
    window.localStorage.setItem(RECENT_CHARACTERS_STORAGE_KEY, JSON.stringify(["jason-kwon"]));
    renderAt("/wow-forever/character/jason-kwon");
    expect(screen.getByRole("alert")).toHaveTextContent(/no character by that name/i);
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Jason Kwon") }));
    expect(settings()).toMatchObject({ characterSlug: null });
    fireEvent.click(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Jason Kwon") }));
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
