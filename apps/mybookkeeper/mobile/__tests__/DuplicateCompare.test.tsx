import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { DUPLICATES_MESSAGES } from "../src/constants/duplicates";
import DuplicateCompareScreen from "../src/features/duplicates/DuplicateCompareScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aDuplicatePair, aDuplicateSide } from "../test-support/aDuplicatePair";
import { holdWrites } from "../test-support/holdWrites";
import { aProperty, startTransactionServer, type FakeTransactionServer } from "../test-support/transactionsServer";

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (path: string) => mockPush(path), back: () => mockBack(), canGoBack: () => true } }));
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

const PAIR_ID = "a1_b1";

async function renderScreen(id = PAIR_ID) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <DuplicateCompareScreen id={id} />
      </ToastProvider>
    </Provider>,
  );
}

function serve(): FakeTransactionServer {
  const server = startTransactionServer([], [aProperty({ id: "p1", name: "Oak Street" }), aProperty({ id: "p2", name: "Elm Street" })]);
  server.duplicates = [
    aDuplicatePair({
      transaction_a: aDuplicateSide({ id: "a1", source_file_name: "invoice.pdf", source_document_id: "d1", description: "Lumber" }),
      transaction_b: aDuplicateSide({ id: "b1", transaction_date: "2026-03-16", vendor: "HOME DEPOT #4410", source_file_name: "bank.csv", property_id: "p2" }),
    }),
  ];
  return server;
}

/** Answers the confirmation the way a person would. */
function answerAlert(button: string): jest.SpyInstance {
  return jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((candidate) => candidate.text === button)?.onPress?.();
  });
}

const writes = (server: FakeTransactionServer) => server.requests.filter((request) => request.method === "post");

describe("comparing a suspected duplicate", () => {
  it("stacks both records and marks what differs", async () => {
    serve();
    await renderScreen();
    expect(await screen.findByText("Same amount, 2 days apart")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Record A: Invoice/PDF" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Record B: Bank import" })).toBeTruthy();
    // Vendor, date, description and property differ; amount and category match.
    expect(screen.getByLabelText("Vendor: HOME DEPOT #4410, differs from the other")).toBeTruthy();
    expect(screen.getByLabelText("Date: Mar 14, 2026, differs from the other")).toBeTruthy();
    expect(screen.getByLabelText("Description: Lumber, differs from the other")).toBeTruthy();
    expect(screen.getByLabelText("Property: Elm Street, differs from the other")).toBeTruthy();
    expect(screen.getAllByLabelText("Amount: $84.20")).toHaveLength(2);
    expect(screen.getAllByLabelText("Category: Maintenance")).toHaveLength(2);
  });

  it("offers no amount or date choice when one record came from the bank, and says whose are kept", async () => {
    const server = serve();
    server.duplicates = [
      aDuplicatePair({
        transaction_a: aDuplicateSide({ id: "a1", source_file_name: "invoice.pdf" }),
        transaction_b: aDuplicateSide({ id: "b1", transaction_date: "2026-03-16", amount: "90.00", is_bank_linked: true }),
      }),
    ];
    await renderScreen();

    expect(await screen.findByText("The amount and date come from the bank: $90.00 on Mar 16, 2026. The record you keep takes them.")).toBeTruthy();
    expect(screen.queryByLabelText("Amount")).toBeNull();
    expect(screen.queryByLabelText("Date")).toBeNull();
  });

  it("opens a record's source document", async () => {
    serve();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("link", { name: /invoice.pdf/ }));
    expect(mockPush).toHaveBeenCalledWith("/documents/d1");
  });

  it("starts each field on the website's default pick, and merges what's picked after confirming", async () => {
    const server = serve();
    const alert = answerAlert("Merge");
    await renderScreen();
    const vendor = await screen.findByLabelText("Vendor");
    // The longer vendor wins by default; the person switches to the other.
    expect(within(vendor).getByRole("radio", { name: /Record B/ }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(within(vendor).getByRole("radio", { name: /Record A/ }));
    expect(screen.getByText("Merged result preview")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Merge these two into one transaction" }));
    expect(alert).toHaveBeenCalledWith("Merge these two?", expect.any(String), expect.any(Array), expect.anything());
    expect(await screen.findByText("Transactions merged successfully")).toBeTruthy();
    const body = JSON.parse(String(writes(server).at(-1)?.data)) as Record<string, unknown>;
    expect(writes(server).at(-1)?.url).toBe("/transactions/duplicates/merge");
    expect(body).toMatchObject({
      transaction_a_id: "a1",
      transaction_b_id: "b1",
      surviving_id: "a1",
      field_overrides: { vendor: "a", transaction_date: "a", description: "a" },
    });
    // The placement the preview showed goes too, so rows that changed meanwhile cannot swap it;
    // the server decides whether that was a hand pick.
    expect(body.field_overrides).toHaveProperty("property_id", "a");
    expect(mockBack).toHaveBeenCalled();
  });

  it("sends the property pick when the person chose the other record's placement", async () => {
    const server = serve();
    answerAlert("Merge");
    await renderScreen();
    const property = await screen.findByLabelText("Property");
    await fireEvent.press(within(property).getByRole("radio", { name: /Record B/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Merge these two into one transaction" }));
    expect(await screen.findByText("Transactions merged successfully")).toBeTruthy();
    const body = JSON.parse(String(writes(server).at(-1)?.data)) as { field_overrides: Record<string, string> };
    expect(body.field_overrides.property_id).toBe("b");
  });

  it("starts the property on the side the server says wins", async () => {
    const server = serve();
    server.duplicates = server.duplicates.map((pair) => ({ ...pair, default_property_side: "b" }));
    await renderScreen();
    const property = await screen.findByLabelText("Property");
    expect(within(property).getByRole("radio", { name: /Record B/ }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("offers no property choice, and sends none, when the merged record is personal", async () => {
    const server = serve();
    server.duplicates = server.duplicates.map((pair) => ({
      ...pair,
      transaction_a: { ...pair.transaction_a, transaction_scope: "personal" },
    }));
    answerAlert("Merge");
    await renderScreen();
    expect(await screen.findByLabelText("Vendor")).toBeTruthy();
    expect(screen.queryByLabelText("Property")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Merge these two into one transaction" }));
    expect(await screen.findByText("Transactions merged successfully")).toBeTruthy();
    const body = JSON.parse(String(writes(server).at(-1)?.data)) as { field_overrides: Record<string, string> };
    expect(body.field_overrides).not.toHaveProperty("property_id");
  });

  it("merges nothing when the confirmation is cancelled", async () => {
    const server = serve();
    answerAlert("Cancel");
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Merge these two into one transaction" }));
    expect(writes(server)).toHaveLength(0);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("dismisses the pair, naming both ids, and goes back", async () => {
    const server = serve();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Mark these two as not duplicates" }));
    expect(await screen.findByText("Marked as not duplicates")).toBeTruthy();
    expect(writes(server).at(-1)?.url).toBe("/transactions/duplicates/dismiss");
    expect(JSON.parse(String(writes(server).at(-1)?.data))).toEqual({ transaction_ids: ["a1", "b1"] });
    expect(mockBack).toHaveBeenCalled();
  });

  it("keeps only one after confirming, and says how many were removed", async () => {
    const server = serve();
    answerAlert("Keep only this one");
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Keep only record B and delete the other" }));
    expect(await screen.findByText("Kept 1 transaction, removed 1")).toBeTruthy();
    expect(writes(server).at(-1)?.url).toBe("/transactions/duplicates/keep");
    expect(JSON.parse(String(writes(server).at(-1)?.data))).toEqual({ keep_id: "b1", delete_ids: ["a1"] });
    expect(mockBack).toHaveBeenCalled();
  });

  it("shows loading on the pressed button at once, and disables the others while it's on its way", async () => {
    serve();
    holdWrites();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Mark these two as not duplicates" }));
    expect(screen.getByText("Dismissing…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Merge these two into one transaction" }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("button", { name: "Keep only record A and delete the other" }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("stays on the comparison and says so when a write fails", async () => {
    const server = serve();
    server.failWritesWith = 500;
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Mark these two as not duplicates" }));
    expect(await screen.findByText("I couldn't mark those as not duplicates. Want to try again?")).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Mark these two as not duplicates" }).props.accessibilityState).not.toMatchObject({ disabled: true });
  });

  it("checks the list after a lost answer, and goes back when the merge landed", async () => {
    const server = serve();
    server.duplicateAnswerLost = "afterSaving";
    answerAlert("Merge");
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Merge these two into one transaction" }));
    expect(await screen.findByText("Transactions merged successfully")).toBeTruthy();
    expect(screen.queryByText(/nothing changed/)).toBeNull();
    expect(writes(server)).toHaveLength(1);
    expect(mockBack).toHaveBeenCalled();
  });

  it("checks the list after a lost answer, and offers a retry only when the pair is still there", async () => {
    const server = serve();
    server.duplicateAnswerLost = "beforeSaving";
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Mark these two as not duplicates" }));
    expect(await screen.findByText("I couldn't mark those as not duplicates. Want to try again?")).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("says it isn't sure when the answer is lost and the list can't be checked either", async () => {
    const server = serve();
    server.duplicateAnswerLost = "afterSaving";
    answerAlert("Keep only this one");
    await renderScreen();
    await screen.findByRole("button", { name: "Keep only record B and delete the other" });
    const adapter = api.defaults.adapter as (config: { url?: string; method?: string }) => Promise<unknown>;
    api.defaults.adapter = ((config: { url?: string; method?: string }) =>
      config.url === "/transactions/duplicates" ? Promise.reject(Object.assign(new Error("Network Error"), { config })) : adapter(config)) as typeof api.defaults.adapter;
    await fireEvent.press(screen.getByRole("button", { name: "Keep only record B and delete the other" }));
    expect(await screen.findByText(DUPLICATES_MESSAGES.unsure)).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it.each([
    [403, "You have read-only access, so I can't change these."],
    [404, "I can't find one of these anymore. It may already have been merged or deleted."],
    [422, "These can't be merged as picked. Try again, or check the values."],
  ])("explains a %s from a merge", async (status, message) => {
    const server = serve();
    server.failWritesWith = status;
    answerAlert("Merge");
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Merge these two into one transaction" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("gives the server's reason when the two are linked to different tenants", async () => {
    const reason = "These transactions are linked to different tenants. Set the same one on both, or clear it on one of them, then try again.";
    const server = serve();
    server.duplicateConflict = reason;
    answerAlert("Merge");
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Merge these two into one transaction" }));
    expect(await screen.findByText(reason)).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("gives a viewer the comparison with no way to change anything", async () => {
    const server = serve();
    server.role = "viewer";
    await renderScreen();
    expect(await screen.findByText(/view-only access/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mark these two as not duplicates" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Merge these two into one transaction" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Keep only record/ })).toBeNull();
    expect(screen.queryByLabelText("Vendor")).toBeNull();
  });

  it("asks which date is right when only the date differs", async () => {
    const server = startTransactionServer([]);
    server.duplicates = [
      aDuplicatePair({ transaction_a: aDuplicateSide({ id: "a1" }), transaction_b: aDuplicateSide({ id: "b1", transaction_date: "2026-03-20" }), date_diff_days: 6 }),
    ];
    await renderScreen();
    expect(await screen.findByText("These look like the same expense from different dates. Which date is correct?")).toBeTruthy();
  });

  it("says it's ready to merge when nothing conflicts", async () => {
    const server = startTransactionServer([]);
    server.duplicates = [aDuplicatePair({ transaction_a: aDuplicateSide({ id: "a1" }), transaction_b: aDuplicateSide({ id: "b1" }), date_diff_days: 0 })];
    await renderScreen();
    expect(await screen.findByText("No conflicts found. All fields match, so it's ready to merge.")).toBeTruthy();
    expect(screen.queryByText("Merged result preview")).toBeNull();
  });

  it("warns when the amounts differ", async () => {
    const server = startTransactionServer([]);
    server.duplicates = [aDuplicatePair({ transaction_a: aDuplicateSide({ id: "a1" }), transaction_b: aDuplicateSide({ id: "b1", amount: "84.00" }) })];
    await renderScreen();
    expect(await screen.findByText("The amounts are different. Check which one is right.")).toBeTruthy();
  });

  it("says when the pair was already resolved, and goes back", async () => {
    serve();
    await renderScreen("zz_yy");
    expect(await screen.findByText("These are already sorted out")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Back to the list" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("shows a skeleton of the stacked records while it loads", async () => {
    serve();
    api.defaults.adapter = () => new Promise(() => undefined);
    await renderScreen();
    expect(screen.getByTestId("duplicate-compare-skeleton")).toBeTruthy();
    expect(screen.getByLabelText("Loading these transactions")).toBeTruthy();
  });

  it("offers a retry when it can't load, and shows the pair on retry", async () => {
    const server = serve();
    server.offline = true;
    await renderScreen();
    expect(await screen.findByText("I couldn't load your possible duplicates.")).toBeTruthy();
    server.offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Same amount, 2 days apart")).toBeTruthy();
  });
});
