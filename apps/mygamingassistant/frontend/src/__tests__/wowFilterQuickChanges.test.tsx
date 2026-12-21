/**
 * Two filter changes made before the first one renders must both reach the address
 * bar (React Router renders a navigation as a transition, so on a slow device the
 * second click lands on the old render). Both events are fired inside one `act`,
 * which holds the render back; the app's browser router writes the address bar at once.
 */
import type { ReactNode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { createBrowserRouter, RouterProvider, type RouteObject } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import StatSearchField from "@/games/wow-forever/components/builds/StatSearchField";
import DropRecipeBrowser from "@/games/wow-forever/components/dropRecipes/DropRecipeBrowser";
import GuildHelpTab from "@/games/wow-forever/components/guild/GuildHelpTab";
import GuildMembersSection from "@/games/wow-forever/components/guild/GuildMembersSection";
import GuildRecipeSearch from "@/games/wow-forever/components/guild/GuildRecipeSearch";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import RecipeBrowser from "@/games/wow-forever/components/recipes/RecipeBrowser";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { usePlaystyle } from "@/games/wow-forever/hooks/usePlaystyle";
import { store } from "@/lib/store";
import { GOAL_PLANNER_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GUILD_SEARCH_DEBOUNCE_MS } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { RECIPE_SEARCH_DEBOUNCE_MS } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { useGoalPlannerGoals } from "@mygamingassistant/api-client/wow/hooks/useGoalPlannerGoals";
import { playstylesFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import { RECIPES_TEXT, RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";

vi.mock("@mygamingassistant/api-client/wow/api/wowGuildApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSearchGuildRecipesQuery: () => ({ isSuccess: false, isError: false, isLoading: true, isFetching: true }),
  useGetGuildHelpQuery: () => ({ isSuccess: true, isError: false, isLoading: false, data: { members: [] } }),
  useGetGuildSimQuery: () => ({ isError: false, isLoading: false, data: { members: [] } }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useHelpCraftingFiles", () => ({
  useHelpCraftingFiles: () => ({ files: new Map(), error: false, retry: () => {} }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useClientItems", () => ({
  useClientItems: () => ({ status: "error" }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useGearData", () => ({
  useGearData: () => ({ status: "error" }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useAuctionPrices", () => ({
  useAuctionPrices: () => ({ prices: undefined }),
}));

const MEMBER: GuildMember = {
  slug: "test-character",
  name: "Test",
  surname: "Character",
  class_name: "Warlock",
  level: 60,
  item_level: 30,
  honorable_kills: null,
  killing_blows: null,
  deaths_from_players: null,
  total_kills: null,
  total_deaths: null,
  dungeons_done: null,
  dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null,
  baseline: null,
  professions: [],
  talents: null,
  rank: 0,
  refreshed_at: "2026-11-12T00:00:00Z",
  blizzard_updated_at: null,
};

function GearSettingsHarness() {
  const [settings, update] = useGearSettings();
  return (
    <>
      <GearSettingsBar settings={settings} onChange={update} />
      <button type="button" onClick={() => update({ view: "mine" })}>
        My lists
      </button>
    </>
  );
}

/** The Builds page's controls, without its data-heavy sections. */
function BuildsHarness() {
  const [settings, update] = useGearSettings();
  const { playstyle, stat, setPlaystyle, setStat } = usePlaystyle(settings.classId);
  return (
    <>
      <GearSettingsBar settings={settings} onChange={update} />
      <SegmentedToggle label="Playstyle" options={playstylesFor(settings.classId)} value={playstyle.id} onChange={setPlaystyle} />
      <StatSearchField value={stat} onChange={setStat} />
    </>
  );
}

function renderBuildsAt(url: string) {
  renderRoutes(url, [
    { path: "/wow-forever/builds", element: <BuildsHarness /> },
    { path: "/wow-forever/builds/:style", element: <BuildsHarness /> },
  ]);
}

function GoalsHarness() {
  const { goals, addProfession } = useGoalPlannerGoals();
  return (
    <>
      <button type="button" onClick={() => addProfession("tailoring")}>
        Add tailoring
      </button>
      <button type="button" onClick={() => addProfession("alchemy")}>
        Add alchemy
      </button>
      <p data-testid="goals">{goals.professions.map((g) => g.profession).join(",")}</p>
    </>
  );
}

/** Routers listen for Back until disposed, so each test's must go with it. */
const routers: ReturnType<typeof createBrowserRouter>[] = [];

function renderRoutes(url: string, routes: RouteObject[]) {
  window.history.replaceState(null, "", url);
  const router = createBrowserRouter(routes);
  routers.push(router);
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
}

function renderAt(url: string, page: ReactNode) {
  renderRoutes(url, [{ path: "*", element: page }]);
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
  afterEach(() => {
    vi.useRealTimers();
    routers.splice(0).forEach((router) => router.dispose());
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
  });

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

  it("Best gear keeps the level and PvP, and a share link's fragment", () => {
    renderAt("/wow-forever/gear#list", <GearSettingsHarness />);
    atOnce(
      () => pick("Your level", "30"),
      () => fireEvent.click(screen.getByRole("checkbox", { name: /Include PvP gear/ })),
    );
    expect(query()).toMatchObject({ lvl: "30", pvp: "1" });
    expect(window.location.hash).toBe("#list");
  });

  it("Best gear doesn't bring back a fragment that choosing a view just left", () => {
    renderAt("/wow-forever/gear#list", <GearSettingsHarness />);
    atOnce(
      () => fireEvent.click(button("My lists")),
      () => pick("Your level", "30"),
    );
    expect(query()).toMatchObject({ view: "mine", lvl: "30" });
    expect(window.location.hash).toBe("");
  });

  it("Builds keeps the stat when the playstyle changes", () => {
    renderBuildsAt("/wow-forever/builds/stat");
    atOnce(
      () => pick("Stat", "stamina"),
      () => fireEvent.click(radio("PvP")),
    );
    expect(window.location.pathname).toBe("/wow-forever/builds/pvp");
    expect(query()).toEqual({ stat: "stamina" });
  });

  it("Builds keeps the playstyle when the stat or a gear setting changes", () => {
    renderBuildsAt("/wow-forever/builds/stat");
    atOnce(
      () => fireEvent.click(radio("PvP")),
      () => pick("Stat", "stamina"),
      () => pick("Your level", "30"),
    );
    expect(window.location.pathname).toBe("/wow-forever/builds/pvp");
    expect(query()).toMatchObject({ stat: "stamina", lvl: "30" });
  });

  it("Builds replaces a playstyle the class doesn't have when a stat is picked", () => {
    renderBuildsAt("/wow-forever/builds/nonsense");
    atOnce(() => pick("Stat", "stamina"));
    expect(window.location.pathname).not.toBe("/wow-forever/builds/nonsense");
    expect(query()).toEqual({ stat: "stamina" });
  });

  it("Goal planner keeps both professions, in the link and saved", () => {
    renderAt("/wow-forever/goal-planner", <GoalsHarness />);
    atOnce(
      () => fireEvent.click(button("Add tailoring")),
      () => fireEvent.click(button("Add alchemy")),
    );
    expect(screen.getByTestId("goals")).toHaveTextContent("tailoring,alchemy");
    expect(query().g).toMatch(/tailoring.*alchemy/);
    expect(window.localStorage.getItem(GOAL_PLANNER_STORAGE_KEY)).toMatch(/tailoring.*alchemy/);
  });

  describe.each([
    {
      box: "Guild member search",
      page: <GuildMembersSection members={[MEMBER]} rosterUpdatedAt={null} titles={new Map()} />,
      label: "Name",
      param: "q",
      delay: GUILD_SEARCH_DEBOUNCE_MS,
    },
    {
      box: "Guild recipe search",
      page: <GuildRecipeSearch slug="topdeadcenter" />,
      label: "Recipe",
      param: "recipe",
      delay: RECIPE_SEARCH_DEBOUNCE_MS,
    },
  ])("$box", ({ page, label, param, delay }) => {
    const box = () => screen.getByLabelText(label);
    const type = (value: string) => fireEvent.change(box(), { target: { value } });
    const wait = () => vi.advanceTimersByTime(delay);

    it("keeps a keystroke typed as the delayed URL write renders", () => {
      vi.useFakeTimers();
      renderAt("/wow-forever/topdeadcenter", page);
      type("lin");
      atOnce(wait, () => type("line"));
      expect(box()).toHaveValue("line");
      act(() => void wait());
      expect(query()[param]).toBe("line");
    });

    it("keeps a deletion typed as the delayed URL write renders", () => {
      vi.useFakeTimers();
      renderAt("/wow-forever/topdeadcenter", page);
      type("lin");
      atOnce(wait, () => type(""));
      expect(box()).toHaveValue("");
      act(() => void wait());
      expect(query()[param]).toBeUndefined();
    });

    it("still follows Back to what it wrote earlier", async () => {
      renderAt("/wow-forever/topdeadcenter", page);
      vi.useFakeTimers();
      type("lin");
      act(() => void wait());
      vi.useRealTimers();
      await act(async () => {
        window.history.pushState(null, "", "/wow-forever/topdeadcenter");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(box()).toHaveValue("");
      await act(async () => {
        window.history.pushState(null, "", `/wow-forever/topdeadcenter?${param}=lin`);
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(box()).toHaveValue("lin");
    });
  });
});
