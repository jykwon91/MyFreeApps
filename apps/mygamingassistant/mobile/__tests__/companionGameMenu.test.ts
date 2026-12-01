import type { CompanionGameEntry } from "@mygamingassistant/api-client/types/companionGameEntry";
import { companionGameMenu } from "../src/utils/companionGameMenu";

jest.mock("../src/constants/companionMenu", () => ({
  OVERVIEW_LABEL: "Overview",
  DESCRIBED_PAGES: ["/g/b"],
}));

const GAME: CompanionGameEntry = {
  slug: "g",
  landingPath: "/g",
  tagline: "",
  categories: [
    { id: "you", title: "You", iconName: "A" },
    { id: "start", title: "Start here", iconName: "B" },
    { id: "world", title: "World", iconName: "C" },
  ],
  overviewCategory: "start",
  features: [
    { path: "/g/a", category: "you", title: "Alpha", iconName: "A", description: "The first." },
    { path: "/g/b", category: "you", title: "Beta", iconName: "B", description: "The second." },
    { path: "/g/c", category: "start", title: "Gamma", iconName: "C", description: "The third." },
  ],
};

describe("companionGameMenu", () => {
  it("makes a group of each category in the registry's order, headed once", () => {
    const groups = companionGameMenu(GAME, "Game");
    expect(groups.map((group) => group.title)).toEqual(["You", "Start here", "World"]);
    expect(groups.map((group) => group.heading)).toEqual(["Game", undefined, undefined]);
  });

  it("lists each category's pages in order, opening on the website", () => {
    const [you, , world] = companionGameMenu(GAME, "Game");
    expect(you.items.map((item) => item.webPath)).toEqual(["/g/a", "/g/b"]);
    expect(world.items).toEqual([]);
  });

  it("leads the overview category with the game's Overview", () => {
    const start = companionGameMenu(GAME, "Game")[1];
    expect(start.items).toEqual([
      { label: "Overview", webPath: "/g" },
      { label: "Gamma", webPath: "/g/c" },
    ]);
  });

  it("describes only the pages that need it", () => {
    const you = companionGameMenu(GAME, "Game")[0];
    expect(you.items.map((item) => item.description)).toEqual([undefined, "The second."]);
  });
});
