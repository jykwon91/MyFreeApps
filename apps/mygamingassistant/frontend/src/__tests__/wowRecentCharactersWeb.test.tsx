/**
 * The looked-up names across tabs and with storage refusing writes: another tab's lookup reaches a
 * mounted page without moving it, and a name that can't be saved is still kept for the visit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { parseRecentCharacters } from "@mygamingassistant/api-client/wow/lib/character/recentCharacters";
import { createStoredValue } from "@mygamingassistant/api-client/wow/lib/platform/createStoredValue";
import WowCharacterPage from "@/games/wow-forever/pages/WowCharacterPage";

vi.mock("@mygamingassistant/api-client/wow/api/wowCharacterApi", () => ({
  useGetCharacterQuery: () => ({ data: undefined, error: undefined, isFetching: false }),
}));

const KEY = RECENT_CHARACTERS_STORAGE_KEY;

/** What a save in another tab does here: storage changes, then the `storage` event. */
function saveInAnotherTab(slugs: string[]) {
  const value = JSON.stringify(slugs);
  window.localStorage.setItem(KEY, value);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: value }));
  });
}

function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderPage(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Link to="/wow-forever/character">Bare page</Link>
      <Routes>
        <Route path="/wow-forever/character" element={<WowCharacterPage />} />
        <Route path="/wow-forever/character/:slug" element={<WowCharacterPage />} />
      </Routes>
      <Path />
    </MemoryRouter>,
  );
}

const path = () => screen.getByTestId("path").textContent;

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("a name looked up in another tab", () => {
  it("reaches a mounted list of looked-up names", () => {
    const { result } = renderHook(() => useRecentCharacters());
    expect(result.current[0]).toEqual([]);

    saveInAnotherTab(["test-character"]);

    expect(result.current[0]).toEqual(["test-character"]);
  });

  it("shows as a chip without moving a page the visitor is typing on", () => {
    renderPage("/wow-forever/character");
    const field = screen.getByLabelText(/character name/i);
    fireEvent.change(field, { target: { value: "Ada Va" } });

    saveInAnotherTab(["test-character"]);

    expect(path()).toBe("/wow-forever/character");
    expect(field).toHaveValue("Ada Va");
    expect(screen.getByRole("button", { name: "Test Character" })).toBeInTheDocument();
  });

  it("is the one the bare page opens the next time it is opened", () => {
    renderPage("/wow-forever/character");
    saveInAnotherTab(["test-character"]);

    fireEvent.click(screen.getByRole("link", { name: "Bare page" }));

    expect(path()).toBe("/wow-forever/character/test-character");
  });

  it("doesn't stop the bare page opening the newest name when reached from a sheet", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["ada-vale"]));
    renderPage("/wow-forever/character");
    expect(path()).toBe("/wow-forever/character/ada-vale");
    saveInAnotherTab(["test-character", "ada-vale"]);
    expect(path()).toBe("/wow-forever/character/ada-vale");

    fireEvent.click(screen.getByRole("link", { name: "Bare page" }));

    expect(path()).toBe("/wow-forever/character/test-character");
  });
});

describe("a saved value storage refuses", () => {
  const refuse = () =>
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

  it("is still read back, as the same object each time", () => {
    const stored = createStoredValue<string[]>("mga.test.refused", parseRecentCharacters, []);
    refuse();
    const next = ["test-character"];

    stored.write(next);

    expect(window.localStorage.getItem("mga.test.refused")).toBeNull();
    expect(stored.read()).toBe(next);
    expect(stored.read()).toBe(next);
  });

  it("gives way once something else changes what is stored", () => {
    const stored = createStoredValue<string[]>("mga.test.refused", parseRecentCharacters, []);
    const refused = refuse();
    stored.write(["test-character"]);
    refused.mockRestore();

    window.localStorage.setItem("mga.test.refused", JSON.stringify(["ada-vale"]));

    expect(stored.read()).toEqual(["ada-vale"]);
    expect(stored.read()).toBe(stored.read());
  });

  it("keeps the looked-up name for this visit", () => {
    const { result } = renderHook(() => useRecentCharacters());
    refuse();

    act(() => result.current[1]("test-character"));

    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(result.current[0]).toEqual(["test-character"]);
  });
});
