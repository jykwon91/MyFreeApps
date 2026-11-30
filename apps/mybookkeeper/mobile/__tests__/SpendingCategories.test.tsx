import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider } from "react-redux";
import { archiveCategoryLabel, renameCategoryLabel, restoreCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../src/constants/spendingCategories";
import SpendingCategoriesScreen from "../src/features/spendingCategories/SpendingCategoriesScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { holdWrites } from "../test-support/holdWrites";
import { aCategory, categoryWrites, startSpendingCategoriesServer } from "../test-support/spendingCategoriesServer";

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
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

afterEach(() => {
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
    expect(screen.getByText(MESSAGES.archived)).toBeTruthy();
    expect(screen.getByRole("button", { name: archiveCategoryLabel("Groceries") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: archiveCategoryLabel("Uncategorized") })).toBeNull();
    expect(screen.getByRole("button", { name: renameCategoryLabel("Uncategorized") })).toBeTruthy();
    expect(screen.getByRole("button", { name: restoreCategoryLabel("Gym") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: renameCategoryLabel("Gym") })).toBeNull();
  });

  it("shows a skeleton that mirrors the rows while loading", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    expect(screen.getByTestId("spending-categories-skeleton")).toBeTruthy();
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
    expect(screen.queryByRole("button", { name: MESSAGES.rename + " Groceries" })).toBeNull();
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
    expect(categoryWrites(server)).toEqual([{ method: "post", url: "/spending-categories", body: { name: "Home improvement" } }]);
    await screen.findByText("Home improvement");
    expect(screen.getByLabelText(MESSAGES.addLabel).props.value).toBe("");
  });

  it("shows a busy button and sends once while the add is on its way", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await screen.findByText("Groceries");
    holdWrites();
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.addLabel), "Travel");
    await fireEvent.press(button(MESSAGES.add));
    await waitFor(() => expect(screen.getByRole("button", { name: MESSAGES.adding }).props.accessibilityState.disabled).toBe(true));
    expect(server.requests.filter((request) => request.method?.toLowerCase() === "post")).toHaveLength(0);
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
    expect(categoryWrites(server)).toEqual([]);
  });

  it("saves the trimmed name, says so and closes the field", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    expect(screen.getByLabelText(MESSAGES.renameLabel).props.value).toBe("Groceries");
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), " Food ");
    await fireEvent.press(button(MESSAGES.save));
    await screen.findByText(MESSAGES.renamed);
    expect(categoryWrites(server)).toEqual([{ method: "patch", url: "/spending-categories/c1", body: { name: "Food" } }]);
    await screen.findByText("Food");
    expect(screen.queryByLabelText(MESSAGES.renameLabel)).toBeNull();
  });

  it("closes without sending when the name is blank or unchanged", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: renameCategoryLabel("Groceries") }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.renameLabel), "   ");
    await fireEvent.press(button(MESSAGES.save));
    await waitFor(() => expect(screen.queryByLabelText(MESSAGES.renameLabel)).toBeNull());
    expect(categoryWrites(server)).toEqual([]);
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

describe("archiving and restoring", () => {
  it("archives a category, says so, and moves it below the live ones", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries, aCategory({ id: "c4", name: "Travel" })] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") }));
    await screen.findByText(MESSAGES.archivedDone);
    expect(categoryWrites(server)).toEqual([{ method: "post", url: "/spending-categories/c1/archive", body: {} }]);
    await screen.findByRole("button", { name: restoreCategoryLabel("Groceries") });
    const names = screen.getAllByText(/^(Groceries|Travel)$/).map((node) => node.props.children);
    expect(names).toEqual(["Travel", "Groceries"]);
  });

  it("restores an archived category and says so", async () => {
    const server = startSpendingCategoriesServer({ categories: [old] });
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: restoreCategoryLabel("Gym") }));
    await screen.findByText(MESSAGES.restored);
    expect(categoryWrites(server)).toEqual([{ method: "post", url: "/spending-categories/c3/unarchive", body: {} }]);
    await screen.findByRole("button", { name: archiveCategoryLabel("Gym") });
  });

  it("locks the button while the archive is on its way", async () => {
    startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    const archive = await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") });
    holdWrites();
    await fireEvent.press(archive);
    await waitFor(() => expect(screen.getByRole("button", { name: `${archiveCategoryLabel("Groceries")}, ${MESSAGES.archiving}` }).props.accessibilityState.disabled).toBe(true));
  });

  it("says it couldn't archive when the server refuses, and leaves the row where it was", async () => {
    const server = startSpendingCategoriesServer({ categories: [groceries] });
    await show();
    const archive = await screen.findByRole("button", { name: archiveCategoryLabel("Groceries") });
    server.refuseNextWriteWith = { status: 400, body: { detail: "nope" } };
    await fireEvent.press(archive);
    await screen.findByText(/I couldn't archive that category/);
    expect(screen.queryByRole("button", { name: restoreCategoryLabel("Groceries") })).toBeNull();
    expect(screen.getByRole("button", { name: archiveCategoryLabel("Groceries") })).toBeTruthy();
  });
});
