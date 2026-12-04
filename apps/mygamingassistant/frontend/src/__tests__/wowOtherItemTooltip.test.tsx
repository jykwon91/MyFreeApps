import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import WowItemPage from "@/games/wow-forever/pages/WowItemPage";
import { pricesLoading } from "@/test/auctionPricesStub";

vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", () => ({ useGetWowPricesQuery: () => pricesLoading() }));

// The generated file: Dwarven Tradeskill Signpost, a reward that is neither gear nor a recipe.
const SIGNPOST = 270868;

describe("reputation reward that isn't gear", () => {
  it("says what it does in its tooltip", async () => {
    render(
      <MemoryRouter>
        <ItemNameLink itemId={SIGNPOST} name="Dwarven Tradeskill Signpost" />
      </MemoryRouter>,
    );
    // jsdom has no focus-visible heuristic: play a keyboard focus, which opens the tooltip at once.
    const link = screen.getByRole("link", { name: "Dwarven Tradeskill Signpost" });
    const matches = link.matches.bind(link);
    vi.spyOn(link, "matches").mockImplementation((selector) => selector === ":focus-visible" || matches(selector));
    act(() => link.focus());
    const block = await screen.findByTestId("other-item", {}, { timeout: 10000 });
    expect(within(block).getByText(/^Use: Display a sign .*\(30 min cooldown\)$/)).toBeInTheDocument();
    expect(within(block).getByText("Requires Alliance - Neutral")).toBeInTheDocument();
    expect(within(block).getByText('"Open for business!"')).toBeInTheDocument();
  }, 20000);

  it("has a page of its own instead of 'not found'", async () => {
    render(
      <MemoryRouter initialEntries={[`/wow-forever/items/${SIGNPOST}`]}>
        <Routes>
          <Route path="/wow-forever/items/:id" element={<WowItemPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const page = await screen.findByTestId("other-item-page", {}, { timeout: 10000 });
    expect(within(page).getByRole("link", { name: "See who sells it on Reputation rewards" })).toHaveAttribute(
      "href",
      "/wow-forever/reputation",
    );
    expect(screen.queryByTestId("item-not-found")).not.toBeInTheDocument();
  }, 20000);
});
