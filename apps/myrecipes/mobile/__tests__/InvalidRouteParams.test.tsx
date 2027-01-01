import { screen } from "@testing-library/react-native";
import { Stack } from "expo-router";
import type { ReactTestRendererJSON } from "react-test-renderer";
import { renderRouter } from "expo-router/testing-library";
import CookRoute from "../app/recipes/[id]/cook";
import RecipeRoute from "../app/recipes/[id]";
import VersionDiffRoute from "../app/recipes/[id]/versions/[vid]/diff";
import VersionRoute from "../app/recipes/[id]/versions/[vid]/index";
import { COOK_SCREEN_TITLE } from "../src/constants/cook";
import { RECIPE_SCREEN_TITLE } from "../src/constants/recipes";
import { VERSION_DIFF_MESSAGES, VERSION_VIEW_MESSAGES } from "../src/constants/versions";
import { INVALID_LINK_MESSAGES } from "../src/constants/invalidLink";

const mockCookScreen = jest.fn();

jest.mock("../src/features/cook/CookScreen", () => ({
  __esModule: true,
  default: () => {
    mockCookScreen();
    return null;
  },
}));

/** The title the native stack header was given, or undefined if none. */
function headerTitle(node: ReactTestRendererJSON | ReactTestRendererJSON[] | null): unknown {
  if (!node) return undefined;
  if (Array.isArray(node)) return node.map(headerTitle).find((title) => title !== undefined);
  if (node.type === "RNSScreenStackHeaderConfig") return node.props.title;
  return headerTitle((node.children ?? []).filter((child): child is ReactTestRendererJSON => typeof child !== "string"));
}

const RECIPE_ID = "3f2b8c1e-9d4a-4e7b-8a6f-1c2d3e4f5a6b";

beforeEach(() => jest.clearAllMocks());

describe("cook route", () => {
  it("says it can't find the recipe for an id that isn't a recipe id, without asking the API", async () => {
    await renderRouter({ "recipes/[id]/cook": CookRoute }, { initialUrl: "/recipes/abc/cook" });
    expect(screen.getByRole("header", { name: INVALID_LINK_MESSAGES.heading })).toBeTruthy();
    expect(mockCookScreen).not.toHaveBeenCalled();
  });

  it("opens cooking for a real id", async () => {
    await renderRouter({ "recipes/[id]/cook": CookRoute }, { initialUrl: `/recipes/${RECIPE_ID}/cook` });
    expect(mockCookScreen).toHaveBeenCalledTimes(1);
  });
});

describe("the header of a link that isn't a recipe", () => {
  const withHeader = (name: string, route: () => React.JSX.Element) => ({ _layout: () => <Stack />, [name]: route });

  it.each([
    ["recipes/[id]", RecipeRoute, "/recipes/1", RECIPE_SCREEN_TITLE],
    ["recipes/[id]/cook", CookRoute, "/recipes/1/cook", COOK_SCREEN_TITLE],
    ["recipes/[id]/versions/[vid]/index", VersionRoute, "/recipes/1/versions/2", VERSION_VIEW_MESSAGES.screenTitle],
    ["recipes/[id]/versions/[vid]/diff", VersionDiffRoute, "/recipes/1/versions/2/diff", VERSION_DIFF_MESSAGES.screenTitle],
  ])("%s is titled for what it is, not by its file name", async (name, route, url, title) => {
    await renderRouter(withHeader(name, route), { initialUrl: url });
    expect(screen.getByRole("header", { name: INVALID_LINK_MESSAGES.heading })).toBeTruthy();
    // The native header's title: with none set, the stack falls back to the route's file name.
    expect(headerTitle(screen.toJSON())).toBe(title);
  });
});
