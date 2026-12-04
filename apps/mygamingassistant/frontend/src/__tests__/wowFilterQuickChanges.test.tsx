/**
 * Two filter changes made before the first one renders must both reach the address
 * bar (React Router renders a navigation as a transition, so on a slow device the
 * second click lands on the old render). Both events are fired inside one `act`,
 * which holds the render back; the browser router writes the address bar at once.
 */
import type { ReactNode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import DropRecipeBrowser from "@/games/wow-forever/components/dropRecipes/DropRecipeBrowser";
import GuildHelpTab from "@/games/wow-forever/components/guild/GuildHelpTab";
import GuildMembersSection from "@/games/wow-forever/components/guild/GuildMembersSection";
import RecipeBrowser from "@/games/wow-forever/components/recipes/RecipeBrowser";
import { store } from "@/lib/store";
import { RECIPES_TEXT, RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";

vi.mock("@mygamingassistant/api-client/wow/api/wowGuildApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useGetGuildHelpQuery: () => ({ isSuccess: true, isError: false, isLoading: false, data: { members: [] } }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useHelpCraftingFiles", () => ({
  useHelpCraftingFiles: () => ({ files: new Map(), error: false, retry: () => {} }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useClientItems", () => ({
  useClientItems: () => ({ status: "error" }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useAuctionPrices", () => ({
  useAuctionPrices: () => ({ prices: undefined }),
}));

const MEMBER: GuildMember = {
  slug: "jason-kwon",
  name: "Jason",
  surname: "Kwon",
  class_name: "Warlock",
  level: 60,
  item_level: 30,
  honorable_kills: null,
  killing_blows: null,
  deaths_from_players: null,
  total_kills: null,
  total_deaths: null,
  dungeons_done: null,
  exalted_reputations: null,
  baseline: null,
  professions: [],
  talents: null,
  rank: 0,
  refreshed_at: "2026-11-12T00:00:00Z",
  blizzard_updated_at: null,
};

function renderAt(url: string, page: ReactNode) {
  window.history.replaceState(null, "", url);
  render(
    <Provider store={store}>
      <BrowserRouter>{page}</BrowserRouter>
    </Provider>,
  );
}

/** Run the events with no render between them. */
function atOnce(...events: (() => void)[]) {
  act(() => events.forEach((event) => event()));
}

function query(): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(window.location.search));
}

const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("WoW filters changed faster than the page renders", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("Drop-only recipes keeps the source, order and trade", () => {
    renderAt("/wow-forever/recipe-drops", <DropRecipeBrowser recipes={[]} faction={FACTION.alliance} />);
    atOnce(
      () => fireEvent.click(radio("Raid")),
      () => fireEvent.click(radio("Best odds")),
      () => fireEvent.click(radio("Bind on pickup")),
    );
    expect(query()).toEqual({ source: "raid", sort: "odds", trade: "bop" });
    expect(radio("Raid")).toHaveAttribute("aria-checked", "true");
  });

  it("Recipes keeps the profession and what it makes", () => {
    const place = {} as VendorPlace;
    renderAt("/wow-forever/recipes", <RecipeBrowser entries={[]} place={place} zoneId={null} level={null} />);
    atOnce(
      () => fireEvent.click(radio(RECIPE_PROFESSION_LABELS.tailoring)),
      () => pick(RECIPES_TEXT.makesLabel, "bags"),
    );
    expect(query()).toEqual({ p: "tailoring", c: "bags" });
  });

  it("Guild help keeps the match type and the PvP weights, and the page's other params", () => {
    renderAt("/wow-forever/topdeadcenter?tab=help", <GuildHelpTab slug="topdeadcenter" />);
    atOnce(
      () => fireEvent.click(button("Gear upgrades")),
      () => fireEvent.click(button("PvP")),
    );
    expect(query()).toEqual({ tab: "help", help_type: "gear", help_mode: "pvp" });
  });

  it("Guild members keeps the class, level and a twice-reversed order", () => {
    renderAt("/wow-forever/topdeadcenter", <GuildMembersSection members={[MEMBER]} rosterUpdatedAt={null} titles={new Map()} />);
    atOnce(
      () => pick("Class", "Warlock"),
      () => pick("Level", "60"),
    );
    expect(query()).toEqual({ class: "Warlock", level: "60" });
    const reverse = button(/reverse$/);
    atOnce(
      () => fireEvent.click(reverse),
      () => fireEvent.click(reverse),
    );
    expect(query()).toEqual({ class: "Warlock", level: "60" });
  });
});
