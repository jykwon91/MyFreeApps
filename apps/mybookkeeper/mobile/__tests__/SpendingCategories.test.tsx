import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import { archiveCategoryLabel, renameCategoryLabel, restoreCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES, SPENDING_CATEGORY_SKELETON_ROWS } from "../src/constants/spendingCategories";
import SpendingCategoriesScreen from "../src/features/spendingCategories/SpendingCategoriesScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { holdAndCountWrites, type HeldWrites } from "../test-support/holdAndCountWrites";
import { holdReads } from "../test-support/holdReads";
import { aCategory, startSpendingCategoriesServer } from "../test-support/spendingCategoriesServer";
import { writesTo } from "../test-support/writesTo";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
});

let held: HeldWrites | null = null;

afterEach(async () => {
  await act(async () => held?.release());
  held = null;
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function show() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <SpendingCategoriesScreen />
      </ToastProvider>
    </Provider>,
  );
}

const sentMethods = (writes: HeldWrites | null) => (writes?.attempts ?? []).map((attempt) => attempt.method?.toLowerCase());
const button = (name: string) => screen.getByRole("button", { name });
const groceries = aCategory({ id: "c1", name: "Groceries" });
const builtIn = aCategory({ id: "c2", name: "Uncategorized", is_default: true });
const old = aCategory({ id: "c3", name: "Gym", archived_at: "2026-02-01T00:00:00Z" });

describe("the spending categories list", () => {
  it("asks for archived categories too and shows live ones before archived ones", async () => {
    const server = startSpendingCategoriesServer({ categories: [old, groceries, builtIn] });
    await show();
    await screen.findByText("Groceries");
    expect(server.requests[0].params).toEqual({ include_archived: true });
    const names = screen.getAllByText(/^(Groceries|Uncategorized|Gym)$/).map((node) => node.props.children);
    expect(names).toEqual(["Groceries", "Uncategorized", "Gym"]);
  });

  it("marks built-in and archived rows, and offers Archive only on non-built-in live rows", async () => {
    startSpendingCategoriesServer({ categories: [groceries, builtIn, old] });
    await show();
    await screen.findByText("Groceries");
    expect(screen.getByText(MESSAGES.builtIn)).toBeTruthy();
    expect(screen.getAllByText(MESSAGES.archived)).toHaveLength(1);
    expect(screen.getByRole("header", { name: MESSAGES.archived })).toBeTruthy();
    expect(screen.getByRole("button", { name: archiveCategoryLabel("Groceries") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: archiveCategoryLabel("Uncategorized") })).toBeNull();
    expect(screen.getByRole("button", { name: renameCategoryLabel("Uncategorized") })).toBeTruthy();
    expect(screen.getByRole("button", { name: restoreCategoryLabel("Gym") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: renameCategoryLabel("Gym") })).toBeNull();
  });

  it("shows a skeleton with the add form and each row's buttons for someone who can write", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    holdReads();
    await show();
    expect(await screen.findByTestId("spending-categories-skeleton-add")).toBeTruthy();
    expect(screen.getAllByTestId("spending-category-skeleton-buttons")).toHaveLength(SPENDING_CATEGORY_SKELETON_ROWS.length);
  });

  it("shows a viewer a skeleton of rows only, with no add form or button placeholders", async () => {
    startSpendingCategoriesServer({ categories: [groceries], role: "viewer" });
    holdReads();
    await show();
    await screen.findByTestId("spending-categories-skeleton");
    await waitFor(() => expect(Object.values(store.getState().api.queries).some((query) => query?.status === "fulfilled")).toBe(true));
    expect(screen.queryByTestId("spending-categories-skeleton-add")).toBeNull();
    expect(screen.queryAllByTestId("spending-category-skeleton-buttons")).toHaveLength(0);
    expect(screen.getByTestId("spending-categories-skeleton").children).toHaveLength(SPENDING_CATEGORY_SKELETON_ROWS.length);
  });

  it("replaces the skeleton with the rows once they load", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    expect(screen.queryByTestId("spending-categories-skeleton")).toBeNull();
  });

  it("shows an empty state when there are none", async () => {
    startSpendingCategoriesServer({ categories: [] });
    await show();
    await screen.findByText(MESSAGES.noneHeading);
    expect(screen.getByText(MESSAGES.noneBody)).toBeTruthy();
  });

  it("says it couldn't load and tries again on request", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    server.failReadsWith = 500;
    await show();
    await screen.findByText(MESSAGES.couldntLoadList);
    server.failReadsWith = null;
    await fireEvent.press(button(MESSAGES.tryAgain));
    await screen.findByText("Groceries");
  });

  it("gives a viewer the list without an add form or buttons", async () => {
    startSpendingCategoriesServer({ categories: [groceries, old], role: "viewer" });
    await show();
    await screen.findByText("Groceries");
    expect(screen.queryByLabelText(MESSAGES.addLabel)).toBeNull();
    expect(screen.queryByRole("button", { name: renameCategoryLabel("Groceries") })).toBeNull();
    expect(screen.queryByRole("button", { name: archiveCategoryLabel("Groceries") })).toBeNull();
    expect(screen.queryByRole("button", { name: restoreCategoryLabel("Gym") })).toBeNull();
  });
});

describe("adding a category", () => {
  it("keeps Add disabled while the name is blank", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    expect(button(MESSAGES.add).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "   ");
    expect(button(MESSAGES.add).props.accessibilityState.disabled).toBe(true);
  });

  it("limits the name to 100 characters", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    expect(screen.getByLabelText(MESSAGES.addLabel).props.maxLength).toBe(100);
  });

  it("sends the trimmed name, says so, clears the field and shows the new row", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "  Home improvement ");
    await fireEvent.press(button(MESSAGES.add));
    await screen.findByText(MESSAGES.added);
    expect(writesTo(server)).toEqual([{ method: "post", url: "/spending-categories", body: { name: "Home improvement" } }]);
    await screen.findByText("Home improvement");
    expect(screen.getByLabelText(MESSAGES.addLabel).props.value).toBe("");
  });

  it("shows a busy button and sends once however many times it's tapped", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    held = holdAndCountWrites();
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Travel");
    await fireEvent.press(button(MESSAGES.add));
    const busy = await screen.findByRole("button", { name: MESSAGES.adding });
    expect(busy.props.accessibilityState.disabled).toBe(true);
    await fireEvent(screen.getByLabelText(MESSAGES.addLabel), "submitEditing");
    await fireEvent(screen.getByLabelText(MESSAGES.addLabel), "submitEditing");
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.added);
    expect(sentMethods(held)).toEqual(["post"]);
  });

  it("keeps anything typed while the add was on its way", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    held = holdAndCountWrites();
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Travel");
    await fireEvent.press(button(MESSAGES.add));
    await screen.findByRole("button", { name: MESSAGES.adding });
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Travel and fun");
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.added);
    expect(screen.getByLabelText(MESSAGES.addLabel).props.value).toBe("Travel and fun");
  });

  it("keeps the keyboard open after Return so the next name can be typed", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    expect(screen.getByLabelText(MESSAGES.addLabel).props.submitBehavior).toBe("submit");
  });

  it("tells the person when the name clashes, and keeps what they typed", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    server.refuseNextWriteWith = { status: 409, body: { detail: "exists" } };
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Groceries");
    await fireEvent.press(button(MESSAGES.add));
    await screen.findByText(/clashes with a category you already have/);
    expect(screen.getByLabelText(MESSAGES.addLabel).props.value).toBe("Groceries");
  });

  it("shows the server's own reason when it refuses the name", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    server.refuseNextWriteWith = { status: 422, body: { detail: "Name is reserved" } };
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Reserved");
    await fireEvent.press(button(MESSAGES.add));
    await screen.findByText("Name is reserved");
  });
});

describe("renaming a category", () => {
  it("opens an inline field with Save and Cancel, and Cancel changes nothing", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "Food");
    await fireEvent.press(button(MESSAGES.cancel));
    expect(screen.getByText("Groceries")).toBeTruthy();
    expect(writesTo(server)).toEqual([]);
  });

  it("saves the trimmed name, says so and closes the field", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    expect(screen.getByLabelText(MESSAGES.renameLabel).props.value).toBe("Groceries");
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), " Food ");
    await fireEvent.press(button(MESSAGES.save));
    await screen.findByText(MESSAGES.renamed);
    expect(writesTo(server)).toEqual([{ method: "patch", url: "/spending-categories/c1", body: { name: "Food" } }]);
    await screen.findByText("Food");
    expect(screen.queryByLabelText(MESSAGES.renameLabel)).toBeNull();
  });

  it("keeps the field open and says why when the rename is refused", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c9", name: "Food" })] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    server.refuseNextWriteWith = { status: 409, body: { detail: "exists" } };
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "Food");
    await fireEvent.press(button(MESSAGES.save));
    await screen.findByText(/clashes with a category you already have/);
    expect(screen.getByLabelText(MESSAGES.renameLabel).props.value).toBe("Food");
  });
});

describe("renaming, more", () => {
  it("closes without sending when the name is unchanged apart from spaces", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), " Groceries ");
    await fireEvent.press(button(MESSAGES.save));
    await waitFor(() => expect(screen.queryByLabelText(MESSAGES.renameLabel)).toBeNull());
    expect(writesTo(server)).toEqual([]);
  });

  it("disables Save while the name is blank", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "   ");
    expect(button(MESSAGES.save).props.accessibilityState.disabled).toBe(true);
  });

  it("locks Save while the rename is on its way, and sends it once", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    held = holdAndCountWrites();
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "Food");
    await fireEvent.press(button(MESSAGES.save));
    const saving = await screen.findByRole("button", { name: MESSAGES.saving });
    expect(saving.props.accessibilityState.disabled).toBe(true);
    await fireEvent(screen.getByLabelText(MESSAGES.renameLabel), "submitEditing");
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.renamed);
    expect(sentMethods(held)).toEqual(["patch"]);
  });

  it("keeps another row's rename field open when an earlier rename finishes", async () => {
    startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c4", name: "Travel" })] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    held = holdAndCountWrites();
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "Food");
    await fireEvent.press(button(MESSAGES.save));
    await screen.findByRole("button", { name: MESSAGES.saving });
    await fireEvent.press(button(renameCategoryLabel("Travel")));
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.renamed);
    expect(screen.getAllByLabelText(MESSAGES.renameLabel)).toHaveLength(1);
    expect(screen.getByLabelText(MESSAGES.renameLabel).props.value).toBe("Travel");
  });

  it("lets only one row be renamed at a time", async () => {
    startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c4", name: "Travel" })] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    expect(screen.getAllByLabelText(MESSAGES.renameLabel)).toHaveLength(1);
    await fireEvent.press(button(renameCategoryLabel("Travel")));
    expect(screen.getAllByLabelText(MESSAGES.renameLabel)).toHaveLength(1);
    expect(screen.getByRole("button", { name: renameCategoryLabel("Groceries") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: renameCategoryLabel("Travel") })).toBeNull();
  });
});

describe("archiving and restoring", () => {
  it("archives a category, says so, and moves it below the live ones", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c4", name: "Travel" })] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") }));
    await screen.findByText(MESSAGES.archivedDone);
    expect(writesTo(server)).toEqual([{ method: "post", url: "/spending-categories/c1/archive", body: {} }]);
    await screen.findByRole("button", { name: restoreCategoryLabel("Groceries") });
    const names = screen.getAllByText(/^(Groceries|Travel)$/).map((node) => node.props.children);
    expect(names).toEqual(["Travel", "Groceries"]);
  });

  it("restores an archived category and says so", async () => {
    const server = startSpendingCategoriesServer({ categories: [old] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: restoreCategoryLabel("Gym") }));
    await screen.findByText(MESSAGES.restored);
    expect(writesTo(server)).toEqual([{ method: "post", url: "/spending-categories/c3/unarchive", body: {} }]);
    await screen.findByRole("button", { name: archiveCategoryLabel("Gym") });
  });

  it("locks the button while the archive is on its way, and Rename with it", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    const archive = await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") });
    held = holdAndCountWrites();
    await fireEvent.press(archive);
    const busy = await screen.findByRole("button", { name: `${archiveCategoryLabel("Groceries")}, ${MESSAGES.archiving}` });
    expect(busy.props.accessibilityState.disabled).toBe(true);
    expect(button(renameCategoryLabel("Groceries")).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(busy);
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.archivedDone);
    expect(sentMethods(held)).toEqual(["post"]);
  });

  it("locks Restore while the restore is on its way", async () => {
    startSpendingCategoriesServer({ categories: [old] });
    await show();
    const restore = await screen.findByRole("button", { name: restoreCategoryLabel("Gym") });
    held = holdAndCountWrites();
    await fireEvent.press(restore);
    const busy = await screen.findByRole("button", { name: `${restoreCategoryLabel("Gym")}, ${MESSAGES.restoring}` });
    expect(busy.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(busy);
    await act(async () => held?.release());
    await screen.findByText(MESSAGES.restored);
    expect(sentMethods(held)).toEqual(["post"]);
  });

  it("says a built-in category can't be archived when the server refuses with a conflict", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    const archive = await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") });
    server.refuseNextWriteWith = { status: 409, body: { detail: "built-in" } };
    await fireEvent.press(archive);
    await screen.findByText(MESSAGES.archiveConflict);
    expect(screen.getByRole("button", { name: archiveCategoryLabel("Groceries") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: restoreCategoryLabel("Groceries") })).toBeNull();
  });

  it("tells the person to rename one when a restore clashes with a live category's name", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c5", name: "Groceries", archived_at: "2026-02-01T00:00:00Z" })] });
    await show();
    const restore = await screen.findByRole("button", { name: restoreCategoryLabel("Groceries") });
    server.refuseNextWriteWith = { status: 409, body: { detail: "A category named Groceries already exists" } };
    await fireEvent.press(restore);
    await screen.findByText(MESSAGES.restoreConflict);
    expect(screen.queryByText(/already in progress/)).toBeNull();
    expect(screen.getByRole("button", { name: restoreCategoryLabel("Groceries") })).toBeTruthy();
  });
});
