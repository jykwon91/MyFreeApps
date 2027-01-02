import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { Provider } from "react-redux";
import VersionDiffScreen from "../src/features/versions/VersionDiffScreen";
import { makeStore } from "../src/lib/store";

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockParams: { id: string; vid: string; against?: string; from?: string };
let mockScreenOptions: { title?: string; headerBackTitle?: string } | undefined;
jest.mock("expo-router", () => ({
  Stack: {
    Screen: ({ options }: { options?: { title?: string; headerBackTitle?: string } }) => {
      mockScreenOptions = options;
      return null;
    },
  },
  router: {
    back: () => mockBack(),
    canGoBack: () => mockCanGoBack,
    replace: (target: unknown) => mockReplace(target),
  },
  useIsFocused: () => true,
  useFocusEffect: (callback: () => void) => {
    const { useEffect } = jest.requireActual("react");
    useEffect(callback, [callback]);
  },
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, canGoBack: () => mockCanGoBack, push: mockPush, replace: mockReplace }),
}));

const SALT = { name: "salt", quantity: 1, unit: "tsp", note: null };
const DIFF = {
  from_version_id: "v1",
  from_version_number: 1,
  to_version_id: "v3",
  to_version_number: 3,
  field_changes: [],
  ingredient_changes: [
    { lineage_key: "lk-salt", change: "changed", before: SALT, after: { ...SALT, quantity: 2 } },
    { lineage_key: "lk-basil", change: "added", before: null, after: { name: "basil", quantity: null, unit: null, note: "torn" } },
  ],
  step_changes: [{ position: 2, change: "removed", before: "Stir often.", after: null }],
  order_changed: false,
};
const RECIPE = { id: "r1", title: "Tomato soup", is_owner: true, latest_version: null };

type Reply = { status: number; data: unknown } | "offline";
let diffReply: Reply;
let recipeReply: Reply;
let gate: Promise<void> = Promise.resolve();
let recipeGate: Promise<void> = Promise.resolve();
let diffRequests: InternalAxiosRequestConfig[];
let store: ReturnType<typeof makeStore>;

const adapter: AxiosAdapter = async (config) => {
  const isDiff = config.url?.endsWith("/diff") ?? false;
  if (isDiff) {
    diffRequests.push(config);
    await gate;
  }
  else await recipeGate;
  const reply = isDiff ? diffReply : recipeReply;
  if (reply === "offline") throw Object.assign(new Error("Network Error"), { config });
  const { status, data } = reply;
  if (status >= 400) throw Object.assign(new Error("failed"), { response: { status, data }, config });
  return { status, data, statusText: "", headers: {}, config };
};

function show() {
  store = makeStore();
  return render(
    <Provider store={store}>
      <VersionDiffScreen />
    </Provider>,
  );
}

function holdResponses(): () => void {
  let open = () => {};
  gate = new Promise((resolve) => {
    open = resolve;
  });
  return open;
}

beforeEach(() => {
  api.defaults.adapter = adapter;
  mockCanGoBack = true;
  mockParams = { id: "r1", vid: "v3", against: "v1", from: "versions" };
  mockScreenOptions = undefined;
  gate = Promise.resolve();
  recipeGate = Promise.resolve();
  diffRequests = [];
  diffReply = { status: 200, data: DIFF };
  recipeReply = { status: 200, data: RECIPE };
});

afterEach(async () => {
  jest.clearAllMocks();
  await act(async () => {
    store.dispatch(baseApi.util.resetApiState());
  });
});

describe("VersionDiffScreen", () => {
  it("asks for the picked pair, and heads the diff with what changed", async () => {
    await show();

    expect(await screen.findByRole("header", { name: "v1 to v3" })).toBeTruthy();
    expect(screen.getByText("3 changes — 2 ingredients, 1 step.")).toBeTruthy();
    expect(diffRequests[0]?.url).toBe("/recipes/r1/versions/v3/diff");
    expect(diffRequests[0]?.params).toEqual({ against: "v1" });
    expect(mockScreenOptions).toEqual({ title: "Changes", headerBackTitle: "Versions" });
  });

  it("diffs against the parent, which may not be the version numbered before, and names Back for a link", async () => {
    // v3 was a tweak of v1 (or a restore of it), so its parent is v1, not v2, and the header says so.
    mockParams = { id: "r1", vid: "v3" };
    await show();

    await screen.findByRole("header", { name: "v1 to v3" });
    expect(diffRequests[0]?.params).toBeUndefined();
    expect(mockScreenOptions?.headerBackTitle).toBe("Recipes");
  });

  it("shows each change with its symbol and word, not colour alone", async () => {
    await show();
    await screen.findByRole("header", { name: "v1 to v3" });

    expect(screen.getByRole("header", { name: "Ingredients" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Steps" })).toBeTruthy();
    expect(screen.getByText("~ Changed")).toBeTruthy();
    expect(screen.getByText("+ Added")).toBeTruthy();
    expect(screen.getByText("− Removed")).toBeTruthy();
    expect(screen.getByLabelText("Changed: 1 tsp salt to 2 tsp salt").props.accessible).toBe(true);
    expect(screen.getByLabelText("Added: basil (torn)")).toBeTruthy();
    expect(screen.getByLabelText("Removed: Stir often.")).toBeTruthy();
    expect(screen.getByText("1 tsp salt").props.style.textDecorationLine).toBe("line-through");
    expect(screen.getByText("2 tsp salt")).toBeTruthy();
  });

  it("says when a section has no changes", async () => {
    diffReply = { status: 200, data: { ...DIFF, step_changes: [] } };
    await show();

    expect(await screen.findByText("No step changes.")).toBeTruthy();
    expect(screen.getByText("2 changes — 2 ingredients, 0 steps.")).toBeTruthy();
  });

  it("shows a tweak that only changed servings and cook time, rather than calling it identical", async () => {
    diffReply = {
      status: 200,
      data: {
        ...DIFF,
        field_changes: [
          { field: "servings", before: "4", after: "8" },
          { field: "cook_minutes", before: 30, after: 45 },
        ],
        ingredient_changes: [],
        step_changes: [],
      },
    };
    await show();

    expect(await screen.findByText("2 changes — 2 details, 0 ingredients, 0 steps.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Identical" })).toBeNull();
    expect(screen.getByRole("header", { name: "Details" })).toBeTruthy();
    expect(screen.getByLabelText("Changed: Servings: 4 to 8").props.accessible).toBe(true);
    expect(screen.getByLabelText("Changed: Cook time: 30 min to 45 min")).toBeTruthy();
    expect(screen.getByText("Cook time:")).toBeTruthy();
    expect(screen.getByText("30 min").props.style.textDecorationLine).toBe("line-through");
    expect(screen.getByText("No ingredient changes.")).toBeTruthy();
  });

  it("shows an emptied field as a dash", async () => {
    diffReply = { status: 200, data: { ...DIFF, field_changes: [{ field: "prep_minutes", before: 10, after: null }] } };
    await show();

    expect(await screen.findByLabelText("Changed: Prep time: 10 min to —")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("leaves out Details when no servings or time changed", async () => {
    await show();

    await screen.findByRole("header", { name: "v1 to v3" });
    expect(screen.queryByRole("header", { name: "Details" })).toBeNull();
  });

  it("calls two versions with no differences identical", async () => {
    diffReply = { status: 200, data: { ...DIFF, ingredient_changes: [], step_changes: [] } };
    await show();

    expect(await screen.findByRole("header", { name: "Identical" })).toBeTruthy();
    expect(screen.getByText("No differences between these versions.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Ingredients" })).toBeNull();
  });

  it("says a version that only reordered ingredients or steps is in a different order, not identical", async () => {
    diffReply = { status: 200, data: { ...DIFF, ingredient_changes: [], step_changes: [], order_changed: true } };
    await show();

    expect(await screen.findByRole("header", { name: "Reordered" })).toBeTruthy();
    expect(screen.getByText("Only the order changed.")).toBeTruthy();
    expect(screen.getByText("Same ingredients and steps, in a different order.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Identical" })).toBeNull();
  });

  it("shows every ingredient row even when an older version repeated a lineage key", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    const pepper = { ...SALT, name: "pepper" };
    diffReply = {
      status: 200,
      data: {
        ...DIFF,
        ingredient_changes: [
          { lineage_key: "lk-salt", change: "changed", before: SALT, after: { ...SALT, quantity: 2 } },
          { lineage_key: "lk-salt", change: "added", before: null, after: pepper },
        ],
      },
    };
    await show();

    expect(await screen.findByLabelText("Changed: 1 tsp salt to 2 tsp salt")).toBeTruthy();
    expect(screen.getByLabelText("Added: 1 tsp pepper")).toBeTruthy();
    // Two rows sharing a React key can be merged or dropped when the list updates.
    expect(consoleError.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    consoleError.mockRestore();
  });

  it("compares the first version against nothing, with everything added", async () => {
    mockParams = { id: "r1", vid: "v1" };
    diffReply = {
      status: 200,
      data: {
        ...DIFF,
        from_version_id: null,
        from_version_number: null,
        to_version_id: "v1",
        to_version_number: 1,
        ingredient_changes: [{ lineage_key: "lk-salt", change: "added", before: null, after: SALT }],
        step_changes: [{ position: 1, change: "added", before: null, after: "Stir." }],
      },
    };
    await show();

    expect(await screen.findByRole("header", { name: "nothing to v1" })).toBeTruthy();
    expect(screen.getAllByText("+ Added")).toHaveLength(2);
  });

  it("shows the header and both sections as placeholders while loading", async () => {
    const open = holdResponses();
    await show();

    expect(screen.getByLabelText("Loading comparison")).toBeTruthy();
    expect(screen.getAllByTestId("diff-skeleton-section")).toHaveLength(2);
    await act(async () => open());
    expect(await screen.findByRole("header", { name: "v1 to v3" })).toBeTruthy();
    expect(screen.queryByLabelText("Loading comparison")).toBeNull();
  });

  it.each([
    [400, "One of these versions isn't part of this recipe, or no longer exists. Go back and pick two versions to compare."],
    [404, "This recipe or one of its versions no longer exists."],
    [422, "This link isn't valid. Go back and pick two versions to compare."],
  ])("says why on a %i, and goes back", async (status, message) => {
    diffReply = { status, data: { detail: "no" } };
    await show();

    expect(await screen.findByRole("header", { name: "Couldn't load this comparison" })).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Go back" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("opens the recipe when there's nothing to go back to", async () => {
    mockCanGoBack = false;
    diffReply = { status: 404, data: { detail: "no" } };
    await show();

    await fireEvent.press(await screen.findByRole("button", { name: "Go back" }));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/recipes/[id]", params: { id: "r1" } });
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it.each([["offline" as Reply], [{ status: 500, data: { detail: "boom" } } as Reply]])(
    "offers Try again when the comparison can't load, shows it working, and shows the diff once it loads",
    async (failure) => {
      diffReply = failure;
      await show();

      expect(
        failure === "offline"
          ? await screen.findByText("We can't reach the server to load this comparison. Check your connection and try again.")
          : await screen.findByRole("header", { name: "Couldn't load this comparison" }),
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Go back" })).toBeNull();
      const requestsBefore = diffRequests.length;

      diffReply = { status: 200, data: DIFF };
      const open = holdResponses();
      await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Try again" }).props.accessibilityState).toMatchObject({ busy: true }),
      );
      await act(async () => open());

      expect(await screen.findByRole("header", { name: "v1 to v3" })).toBeTruthy();
      expect(diffRequests.length).toBe(requestsBefore + 1);
    },
  );

  it("tries again on a pull, and keeps the diff with a notice when that fails", async () => {
    diffReply = "offline";
    await show();
    await screen.findByText("Couldn't load this comparison");

    diffReply = { status: 200, data: DIFF };
    await act(async () => {
      await screen.getByTestId("version-diff").props.refreshControl.props.onRefresh();
    });
    expect(screen.getByRole("header", { name: "v1 to v3" })).toBeTruthy();

    diffReply = "offline";
    await act(async () => {
      await screen.getByTestId("version-diff").props.refreshControl.props.onRefresh();
    });
    expect(screen.getByText("Couldn't update this comparison. Check your connection and try again.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "v1 to v3" })).toBeTruthy();
  });

  it("offers its owner a tweak, which knows it was opened from the diff", async () => {
    await show();

    await fireEvent.press(await screen.findByRole("button", { name: "Tweak this recipe" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/recipes/[id]/tweak", params: { id: "r1", from: "diff" } });
  });

  it("holds the owner's Tweak button's place while loading", async () => {
    const open = holdResponses();
    await show();

    expect(await screen.findByTestId("diff-skeleton-tweak", { includeHiddenElements: true })).toBeTruthy();
    await act(async () => open());
    expect(await screen.findByRole("button", { name: "Tweak this recipe" })).toBeTruthy();
  });

  it("says someone else's recipe wasn't found instead of showing its changes", async () => {
    recipeReply = { status: 200, data: { ...RECIPE, is_owner: false } };
    await show();

    expect(await screen.findByRole("header", { name: "Recipe not found" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "v1 to v3" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tweak this recipe" })).toBeNull();
  });

  it("says the same of a recipe that doesn't say it is the user's own", async () => {
    const { is_owner: _omitted, ...unsaid } = RECIPE;
    recipeReply = { status: 200, data: unsaid };
    await show();

    expect(await screen.findByRole("header", { name: "Recipe not found" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "v1 to v3" })).toBeNull();
  });

  it("holds placeholders until the recipe says it is the user's own, even with the diff loaded", async () => {
    let open = () => {};
    recipeGate = new Promise((resolve) => {
      open = resolve;
    });
    await show();
    await waitFor(() => expect(diffRequests).toHaveLength(1));

    expect(screen.getByLabelText("Loading comparison")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "v1 to v3" })).toBeNull();
    await act(async () => open());
    expect(await screen.findByRole("header", { name: "v1 to v3" })).toBeTruthy();
  });

  it("says the comparison can't load when the recipe can't, and tries again", async () => {
    recipeReply = "offline";
    await show();

    expect(await screen.findByText("Couldn't load this comparison")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "v1 to v3" })).toBeNull();
    recipeReply = { status: 200, data: RECIPE };
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("header", { name: "v1 to v3" })).toBeTruthy();
  });
});
