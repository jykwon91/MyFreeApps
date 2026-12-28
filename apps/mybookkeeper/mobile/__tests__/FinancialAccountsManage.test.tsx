import { FINANCIAL_ACCOUNT_FORM_TEXT as FORM_TEXT } from "@mybookkeeper/api-client/constants/financialAccountFormText";
import api from "@platform/core/lib/api";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../src/constants/financialAccountForm";
import { FINANCIAL_ACCOUNT_MESSAGES } from "../src/constants/financialAccounts";
import FinancialAccountsScreen from "../src/features/financialAccounts/FinancialAccountsScreen";
import { isoFromDate } from "../src/lib/localDate";
import { anAccount } from "../test-support/financialAccountsServer";
import { holdAndCountWrites } from "../test-support/holdAndCountWrites";
import { bodyOfRequest, startPlaidServer, type PlaidServer } from "../test-support/plaidServer";
import { dismissAlert, pressAlertButton } from "../test-support/pressAlertButton";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  usePreventRemove: jest.fn(),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const originalAdapter = api.defaults.adapter;
const checking = anAccount({ id: "a1", name: "Test Account 1", institution_name: "Test Bank", mask: "1111", current_balance_cents: 100000 });
const closedSavings = anAccount({ id: "a2", name: "Test Account 2", account_type: "savings", mask: null, institution_name: null, closed_on: "2026-06-30" });
const TODAY = isoFromDate(new Date());

beforeEach(() => {
  resetSignedInStore();
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function show(initial: Parameters<typeof startPlaidServer>[0] = {}): Promise<PlaidServer> {
  const server = startPlaidServer({ accounts: [checking, closedSavings], ...initial });
  await renderScreen(<FinancialAccountsScreen />);
  await screen.findByText("Test Account 1 ··1111");
  await waitFor(() => expect(server.workspacesAnswered).toBeGreaterThan(0));
  return server;
}

function accountWrites(server: PlaidServer, method: string) {
  return server.requests.filter((config) => (config.method ?? "get").toLowerCase() === method && (config.url ?? "").startsWith("/financial-accounts"));
}

async function openRowSheet(name: string): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name }));
}

async function chooseKind(label: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name: /^Kind of account/ }));
  await fireEvent.press(await screen.findByRole("radio", { name: label }));
}

describe("adding an account by hand", () => {
  it("shows no add button to someone who may only look", async () => {
    await show({ role: "viewer" });
    expect(screen.queryByRole("button", { name: FORM_TEXT.add })).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.editLabel("Test Account 1 ··1111") })).toBeNull();
    expect(screen.queryByRole("button", { name: MESSAGES.updateBalanceLabel("Test Account 1 ··1111") })).toBeNull();
  });

  it("asks for a name and a kind before sending anything", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText("Give the account a name.")).toBeTruthy();
    expect(screen.getByText("Pick the kind of account.")).toBeTruthy();
    expect(accountWrites(server, "post")).toHaveLength(0);
  });

  it("sends the same fields the website sends, then closes, says so and lists it", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Savings");
    await fireEvent.changeText(screen.getByLabelText(/^Bank or institution/), "Test Bank");
    await fireEvent.changeText(screen.getByLabelText(/^Last digits/), "2222");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));

    expect(await screen.findByText(FORM_TEXT.added)).toBeTruthy();
    expect(accountWrites(server, "post").map(bodyOfRequest)).toEqual([
      {
        name: "Test Account 3",
        account_type: "savings",
        institution_name: "Test Bank",
        mask: "2222",
        current_balance_cents: null,
        balance_as_of: null,
        mortgage_id: null,
      },
    ]);
    expect(screen.queryByText(MESSAGES.saveNew)).toBeNull();
    expect(await screen.findByText("Test Account 3 ··2222")).toBeTruthy();
  });

  it("wants a date for a balance, and a plain amount", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Checking");
    await fireEvent.changeText(screen.getByLabelText(/^Balance \(\$\)/), "12.5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText("Say what date that balance is from.")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(/^Balance \(\$\)/), "twelve");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText("Enter an amount like 1234.56 (a minus sign is fine).")).toBeTruthy();
    expect(accountWrites(server, "post")).toHaveLength(0);
  });

  it("types a balance on a keyboard that has a minus key", async () => {
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    expect((await screen.findByLabelText(/^Balance \(\$\)/)).props.keyboardType).toBe("numbers-and-punctuation");
  });

  it("shows how much of each limit is used from the first keystroke, and cuts what goes over", async () => {
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await screen.findByLabelText(/^Name/);
    const counters = () => screen.getAllByTestId("character-counter", { includeHiddenElements: true }).map((counter) => counter.props.children);
    expect(counters()).toEqual(["0 / 100", "0 / 255", "0 / 4"]);

    await fireEvent.changeText(screen.getByLabelText(/^Name/), "Test");
    expect(counters()[0]).toBe("4 / 100");
    // A paste past the limit is cut to what fits, never dropped whole.
    await fireEvent.changeText(screen.getByLabelText(/^Name/), "x".repeat(150));
    expect(screen.getByLabelText(/^Name/).props.value).toBe("x".repeat(100));
    expect(counters()[0]).toBe("100 / 100");
    await fireEvent.changeText(screen.getByLabelText(/^Name/), `${"x".repeat(100)}y`);
    expect(screen.getByLabelText(/^Name/).props.value).toBe("x".repeat(100));

    await fireEvent.changeText(screen.getByLabelText(/^Last digits/), "12345");
    expect(screen.getByLabelText(/^Last digits/).props.value).toBe("1234");
    expect(counters()[2]).toBe("4 / 4");
  });

  it("shows the wait on the button from the tap and sends one request for two taps", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Checking");
    const held = holdAndCountWrites();
    const save = screen.getByRole("button", { name: MESSAGES.saveNew });
    await act(async () => {
      void fireEvent.press(save);
      void fireEvent.press(save);
    });
    expect(await screen.findByRole("button", { name: MESSAGES.saving })).toBeDisabled();
    expect(held.attempts).toHaveLength(1);
    await act(async () => held.release());
    expect(await screen.findByText(FORM_TEXT.added)).toBeTruthy();
    expect(accountWrites(server, "post")).toHaveLength(1);
  });

  it("keeps what was typed and says why when the server refuses", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Checking");
    server.failNextWrite = { status: 422, detail: "Pick a name you haven't used." };
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText("Pick a name you haven't used.")).toBeTruthy();
    expect(screen.getByLabelText(/^Name/).props.value).toBe("Test Account 3");
    expect(screen.getByRole("button", { name: MESSAGES.saveNew })).toBeEnabled();
  });

  it("warns that it may have saved when the answer is lost, so it isn't added twice", async () => {
    const server = await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Checking");
    server.failNextWrite = { status: 502, detail: undefined };
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(/Check your accounts before trying again/)).toBeTruthy();
  });

  it("offers the mortgages to tie a mortgage account to, and sends the one chosen", async () => {
    const server = await show({
      mortgages: [{ id: "m1", property_name: "Test House", lender: "Test Lender" } as never],
    });
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await chooseKind("Checking");
    expect(screen.queryByText(MESSAGES.mortgage)).toBeNull();
    await chooseKind("Mortgage");
    await fireEvent.press(await screen.findByRole("radio", { name: "Test House — Test Lender" }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await screen.findByText(FORM_TEXT.added);
    expect(accountWrites(server, "post").map(bodyOfRequest)).toEqual([expect.objectContaining({ account_type: "mortgage", mortgage_id: "m1" })]);
  });

  it("offers no mortgage link when there are no mortgages to link", async () => {
    await show({ mortgages: [] });
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await chooseKind("Mortgage");
    await waitFor(() => expect(screen.queryByLabelText(MESSAGES.mortgagesLoading)).toBeNull());
    expect(screen.queryByText(MESSAGES.mortgage)).toBeNull();
    expect(screen.queryByRole("radio", { name: MESSAGES.mortgageNone })).toBeNull();
  });

  it("asks before throwing away what was typed", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await show();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.add }));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 3");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.cancel }));
    expect(alert).toHaveBeenCalled();
    await dismissAlert(alert);
    expect(screen.getByLabelText(/^Name/).props.value).toBe("Test Account 3");
  });
});

describe("changing an account", () => {
  it("starts from what the account holds and sends the whole form, then says it saved", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.editLabel("Test Account 1 ··1111"));
    expect((await screen.findByLabelText(/^Name/)).props.value).toBe("Test Account 1");
    expect(screen.getByLabelText(/^Balance \(\$\)/).props.value).toBe("1000");
    await fireEvent.changeText(screen.getByLabelText(/^Name/), "Test Account 1b");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));

    expect(await screen.findByText(FORM_TEXT.saved)).toBeTruthy();
    expect(accountWrites(server, "patch").map(bodyOfRequest)).toEqual([
      {
        name: "Test Account 1b",
        account_type: "checking",
        institution_name: "Test Bank",
        mask: "1111",
        current_balance_cents: 100000,
        balance_as_of: "2026-12-18",
        mortgage_id: null,
      },
    ]);
    expect(accountWrites(server, "patch")[0].url).toBe("/financial-accounts/a1");
    expect(await screen.findByText("Test Account 1b ··1111")).toBeTruthy();
  });

  it("says the server's reason for a refusal and keeps the form open", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.editLabel("Test Account 1 ··1111"));
    await fireEvent.changeText(await screen.findByLabelText(/^Name/), "Test Account 1b");
    server.failNextWrite = { status: 403, detail: "Forbidden" };
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText("You have view-only access, so I can't save this.")).toBeTruthy();
    expect(screen.getByRole("button", { name: MESSAGES.saveEdit })).toBeEnabled();
  });

  it("closes an open account, dated today", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.editLabel("Test Account 1 ··1111"));
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.closeAccount }));
    expect(await screen.findByText(FORM_TEXT.closedToast)).toBeTruthy();
    expect(accountWrites(server, "patch").map(bodyOfRequest)).toEqual([{ closed_on: TODAY }]);
  });

  it("reopens a closed account", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.editLabel("Test Account 2"));
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.reopenAccount }));
    expect(await screen.findByText(FORM_TEXT.reopenedToast)).toBeTruthy();
    expect(accountWrites(server, "patch").map(bodyOfRequest)).toEqual([{ closed_on: null }]);
  });

  it("shows the wait on Close alone, not on Save", async () => {
    await show();
    await openRowSheet(MESSAGES.editLabel("Test Account 1 ··1111"));
    const held = holdAndCountWrites();
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.closeAccount }));
    expect(await screen.findByRole("button", { name: MESSAGES.closing })).toBeDisabled();
    expect(screen.getByRole("button", { name: MESSAGES.saveEdit })).toBeDisabled();
    await act(async () => held.release());
    await screen.findByText(FORM_TEXT.closedToast);
  });
});

describe("updating a balance", () => {
  it("offers it on an open account only", async () => {
    await show();
    expect(screen.getByRole("button", { name: MESSAGES.updateBalanceLabel("Test Account 1 ··1111") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.updateBalanceLabel("Test Account 2") })).toBeNull();
  });

  it("sends the balance with today's date and nothing else", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.updateBalanceLabel("Test Account 1 ··1111"));
    const balance = await screen.findByLabelText(/^Balance \(\$\)/);
    expect(balance.props.value).toBe("1000");
    await fireEvent.changeText(balance, "-25.5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveBalance }));
    expect(await screen.findByText(FORM_TEXT.balanceSaved)).toBeTruthy();
    expect(accountWrites(server, "patch").map(bodyOfRequest)).toEqual([{ current_balance_cents: -2550, balance_as_of: TODAY }]);
  });

  it("clears the balance and its date together when it is emptied", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.updateBalanceLabel("Test Account 1 ··1111"));
    await fireEvent.changeText(await screen.findByLabelText(/^Balance \(\$\)/), "");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveBalance }));
    await screen.findByText(FORM_TEXT.balanceSaved);
    expect(accountWrites(server, "patch").map(bodyOfRequest)).toEqual([{ current_balance_cents: null, balance_as_of: null }]);
  });

  it("refuses an amount it can't read without sending it", async () => {
    const server = await show();
    await openRowSheet(MESSAGES.updateBalanceLabel("Test Account 1 ··1111"));
    await fireEvent.changeText(await screen.findByLabelText(/^Balance \(\$\)/), "1,2,3x");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveBalance }));
    expect(await screen.findByText("Enter an amount like 1234.56 (a minus sign is fine).")).toBeTruthy();
    expect(accountWrites(server, "patch")).toHaveLength(0);
  });
});

describe("deleting an account", () => {
  async function askToDelete(alert: jest.SpiedFunction<typeof Alert.alert>): Promise<void> {
    await openRowSheet(MESSAGES.editLabel("Test Account 1 ··1111"));
    await fireEvent.press(await screen.findByRole("button", { name: FORM_TEXT.deleteAccount }));
    expect(alert.mock.calls.at(-1)?.slice(0, 2)).toEqual([FORM_TEXT.deleteTitle, FORM_TEXT.deleteDescription]);
  }

  it("asks first, and keeps the account when the person backs out", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    await pressAlertButton(alert, MESSAGES.cancel);
    expect(accountWrites(server, "delete")).toHaveLength(0);
    expect(screen.getByRole("button", { name: FORM_TEXT.deleteAccount })).toBeEnabled();
  });

  it("treats Android's Back on the question as keeping the account", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    await dismissAlert(alert);
    expect(accountWrites(server, "delete")).toHaveLength(0);
  });

  it("deletes it, closes the form and offers Undo, which brings it back", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    await pressAlertButton(alert, MESSAGES.deleteConfirm);

    expect(await screen.findByText(FORM_TEXT.deleted)).toBeTruthy();
    expect(accountWrites(server, "delete").map((config) => config.url)).toEqual(["/financial-accounts/a1"]);
    await waitFor(() => expect(screen.queryByText("Test Account 1 ··1111")).toBeNull());
    expect(screen.queryByRole("button", { name: FORM_TEXT.deleteAccount })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: FORM_TEXT.undo }));
    await waitFor(() => expect(accountWrites(server, "post").map((config) => config.url)).toEqual(["/financial-accounts/a1/restore"]));
    expect(await screen.findByText("Test Account 1 ··1111")).toBeTruthy();
    expect(await screen.findByText(MESSAGES.restored)).toBeTruthy();
  });

  it("says it is restoring from the tap on Undo, until the answer comes", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await show();
    await askToDelete(alert);
    await pressAlertButton(alert, MESSAGES.deleteConfirm);
    await screen.findByText(FORM_TEXT.deleted);
    const held = holdAndCountWrites();
    await fireEvent.press(screen.getByRole("button", { name: FORM_TEXT.undo }));
    expect(await screen.findByText(MESSAGES.restoring)).toBeTruthy();
    await act(async () => held.release());
    expect(await screen.findByText(MESSAGES.restored)).toBeTruthy();
  });

  it("says its mortgage is linked elsewhere when Undo is refused with a conflict", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    await pressAlertButton(alert, MESSAGES.deleteConfirm);
    await screen.findByText(FORM_TEXT.deleted);
    server.failNextWrite = { status: 409, detail: "mortgage linked" };
    await fireEvent.press(screen.getByRole("button", { name: FORM_TEXT.undo }));
    expect(await screen.findByText(MESSAGES.restoreMortgageUnavailable)).toBeTruthy();
  });

  it("says when Undo didn't bring it back", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    await pressAlertButton(alert, MESSAGES.deleteConfirm);
    await screen.findByText(FORM_TEXT.deleted);
    server.failNextWrite = { status: 404, detail: "gone" };
    await fireEvent.press(screen.getByRole("button", { name: FORM_TEXT.undo }));
    expect(await screen.findByText(/restore that account/)).toBeTruthy();
  });

  it("keeps the form open and says so when the delete didn't go through", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const server = await show();
    await askToDelete(alert);
    server.failNextWrite = { status: 403, detail: "Forbidden" };
    await pressAlertButton(alert, MESSAGES.deleteConfirm);
    expect(await screen.findByText("You have view-only access, so I can't delete this.")).toBeTruthy();
    expect(screen.getByRole("button", { name: FORM_TEXT.deleteAccount })).toBeEnabled();
    expect(screen.queryByText(FORM_TEXT.deleted)).toBeNull();
  });

  it("shows the wait on the delete button while it is on its way", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await show();
    await askToDelete(alert);
    const held = holdAndCountWrites();
    await pressAlertButton(alert, MESSAGES.deleteConfirm);
    expect(await screen.findByRole("button", { name: MESSAGES.deleting })).toBeDisabled();
    await act(async () => held.release());
    await screen.findByText(FORM_TEXT.deleted);
  });
});

describe("the empty list", () => {
  it("offers a writer a way to add the first account", async () => {
    startPlaidServer({ accounts: [] });
    await renderScreen(<FinancialAccountsScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: FINANCIAL_ACCOUNT_MESSAGES.addFirst }));
    expect(await screen.findByLabelText(/^Name/)).toBeTruthy();
  });
});
