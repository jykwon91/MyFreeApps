import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { AxiosAdapter } from "axios";
import { Provider } from "react-redux";
import { MORTGAGE_FORM_MESSAGES as MESSAGES } from "../src/constants/mortgageForm";
import MortgageEditScreen from "../src/features/mortgages/MortgageEditScreen";
import MortgageFormScreen from "../src/features/mortgages/MortgageFormScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { holdWrites } from "../test-support/holdWrites";
import { SHOWN } from "@platform/mobile/test-support/shown";

let mockDecimalSeparator: "." | "," = ".";
// deviceDecimalSeparator reads the device locale through this.
jest.mock("@platform/core/utils/localeDecimalSeparator", () => ({ localeDecimalSeparator: () => mockDecimalSeparator }));
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockPreventRemove = { active: false };
jest.mock("expo-router", () => ({
  router: { back: () => mockBack(), canGoBack: () => true, push: (path: string) => mockPush(path), replace: jest.fn() },
  usePreventRemove: (active: boolean) => {
    mockPreventRemove.active = active;
  },
}));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const mockStatement = { source_document_id: "55555555-5555-5555-5555-555555555555", lender: null, account_number: null, current_balance_cents: 25_050, statement_date: null, original_principal_cents: null, interest_rate: null, rate_type: null, fixed_until: null, maturity_date: null, term_months: null, monthly_principal_cents: null, monthly_interest_cents: null, monthly_escrow_cents: null, notes: null, confidence: "high", warnings: [], unrepresented: [] };
// Reading a statement needs a photo or a library document: this stands in for it and hands over a fixed draft.
jest.mock("../src/features/documentReader/DocumentReader", () => {
  const { Pressable } = jest.requireActual("react-native");
  return { __esModule: true, default: ({ onRead }: { onRead: (draft: unknown) => void }) => <Pressable accessibilityLabel="Read the test statement" onPress={() => onRead(mockStatement)} /> };
});

const originalAdapter = api.defaults.adapter;

const loan: Mortgage = {
  id: "m1",
  user_id: "u1",
  organization_id: "o1",
  property_id: "pr1",
  property_name: "Oak Street",
  source_document_id: null,
  lender: "First Bank",
  account_number: null,
  current_balance_cents: 41_200_000,
  statement_date: "2026-08-13",
  original_principal_cents: null,
  interest_rate: "2.990",
  rate_type: "fixed",
  fixed_until: null,
  maturity_date: null,
  term_months: null,
  monthly_principal_cents: null,
  monthly_interest_cents: null,
  monthly_escrow_cents: null,
  notes: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

interface Request {
  method?: string;
  url?: string;
  data?: unknown;
}

function startServer({
  role = "owner",
  write = 200,
  properties = [{ id: "pr1", name: "Oak Street" }],
  mortgage = loan,
}: { mortgage?: Mortgage; role?: string; write?: number | "offline"; properties?: { id: string; name: string }[] } = {}) {
  const requests: Request[] = [];
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config);
    const ok = (data: unknown) => ({ data, status: 200, statusText: "OK", headers: {}, config });
    if (config.url === "/organizations") return ok([{ id: "w1", name: "Mine", org_role: role }]);
    if (config.method?.toLowerCase() === "get") return config.url === "/properties" ? ok(properties) : ok(mortgage);
    if (write === "offline") return Promise.reject(new Error("Network Error"));
    if (write !== 200) return Promise.reject({ response: { status: write, data: { detail: "raw server text" } }, config, isAxiosError: true });
    return ok(loan);
  };
  api.defaults.adapter = adapter;
  return requests;
}

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  mockPreventRemove.active = false;
  mockDecimalSeparator = ".";
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function show(element: React.ReactElement) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{element}</ToastProvider>
    </Provider>,
  );
}

const writes = (requests: Request[]) => requests.filter((request) => request.method?.toLowerCase() === "patch");

describe("editing a mortgage", () => {
  it("saves a changed rate, says so, and leaves", async () => {
    const requests = startServer();
    await show(<MortgageEditScreen id="m1" />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writes(requests)[0].data))).toMatchObject({ interest_rate: "6.5" });
    expect(await screen.findByText(MESSAGES.updated)).toBeTruthy();
  });

  it("saves a decimal-comma amount as the cents that were typed", async () => {
    mockDecimalSeparator = ",";
    const requests = startServer();
    await show(<MortgageEditScreen id="m1" />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.monthlyEscrow), "1250,50");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writes(requests)[0].data))).toMatchObject({ monthly_escrow_cents: 125050 });
  });

  it("saves a decimal-comma rate as the rate that was typed, and gives comma examples when refusing one", async () => {
    mockDecimalSeparator = ",";
    const requests = startServer();
    await show(<MortgageEditScreen id="m1" />);
    const rate = await screen.findByLabelText(MESSAGES.rate);
    await fireEvent.changeText(rate, "7,1255");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText("Use at most three decimal places, like 7,125.", SHOWN)).toBeTruthy();
    expect(writes(requests)).toHaveLength(0);
    await fireEvent.changeText(rate, "7,125");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writes(requests)[0].data))).toMatchObject({ interest_rate: "7.125" });
  });

  it("reads a pasted $1,250.50 on a dot phone and refuses a negative with its own wording", async () => {
    const requests = startServer();
    await show(<MortgageEditScreen id="m1" />);
    const escrow = await screen.findByLabelText(MESSAGES.monthlyEscrow);
    await fireEvent.changeText(escrow, "-5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(/can't be negative/, SHOWN)).toBeTruthy();
    expect(writes(requests)).toHaveLength(0);
    await fireEvent.changeText(escrow, "$1,250.50");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writes(requests)[0].data))).toMatchObject({ monthly_escrow_cents: 125050 });
  });

  it("points at a rate the server would refuse, without sending it", async () => {
    const requests = startServer();
    await show(<MortgageEditScreen id="m1" />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.rate), "30");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(/above 0 and below 25/, SHOWN)).toBeTruthy();
    expect(writes(requests)).toHaveLength(0);
  });

  describe.each([[".", "250.5"], [",", "250,5"]] as const)("on a %s keypad", (separator, shown) => {
    const cheap = { ...loan, current_balance_cents: 25_050 };

    it("opens an amount with the keypad's own decimal separator, and is not counted as changed", async () => {
      mockDecimalSeparator = separator;
      startServer({ mortgage: cheap });
      await show(<MortgageEditScreen id="m1" />);
      expect(await screen.findByLabelText(MESSAGES.balance)).toHaveDisplayValue(shown);
      expect(mockPreventRemove.active).toBe(false);
    });

    it("never reads the prefilled amount plus two more typed digits as 250,505 dollars: it refuses and sends nothing", async () => {
      mockDecimalSeparator = separator;
      const requests = startServer({ mortgage: cheap });
      await show(<MortgageEditScreen id="m1" />);
      const field = await screen.findByLabelText(MESSAGES.balance);
      await fireEvent.changeText(field, `${field.props.value}05`);
      await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
      expect(writes(requests)).toHaveLength(0);
    });

    it("saves the prefilled amount with one more typed digit as $250.55", async () => {
      mockDecimalSeparator = separator;
      const requests = startServer({ mortgage: cheap });
      await show(<MortgageEditScreen id="m1" />);
      const field = await screen.findByLabelText(MESSAGES.balance);
      await fireEvent.changeText(field, `${field.props.value}5`);
      await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
      await waitFor(() => expect(mockBack).toHaveBeenCalled());
      expect(JSON.parse(String(writes(requests)[0].data))).toMatchObject({ current_balance_cents: 25_055 });
    });
  });

  it("guards leaving once something changed, and asks before discarding", async () => {
    startServer();
    await show(<MortgageEditScreen id="m1" />);
    const rate = await screen.findByLabelText(MESSAGES.rate);
    expect(mockPreventRemove.active).toBe(false);
    await fireEvent.changeText(rate, "6.5");
    expect(mockPreventRemove.active).toBe(true);
  });

  it("shows busy on the button at once and blocks a second press while saving", async () => {
    const requests = startServer();
    holdWrites();
    await show(<MortgageEditScreen id="m1" />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(MESSAGES.saving)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saving }));
    expect(requests.filter((r) => r.method?.toLowerCase() === "patch")).toHaveLength(0);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it.each([
    [403, MESSAGES.viewOnly],
    [404, MESSAGES.gone],
    [409, MESSAGES.retry],
    [413, MESSAGES.retry],
    [415, MESSAGES.retry],
    [422, MESSAGES.invalid],
    [500, MESSAGES.retry],
    ["offline", MESSAGES.changeUnsure],
  ] as const)("keeps the typing and shows fixed copy for %s", async (write, copy) => {
    startServer({ write });
    await show(<MortgageEditScreen id="m1" />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(copy)).toBeTruthy();
    expect(screen.queryByText(/raw server text/, SHOWN)).toBeNull();
    expect(screen.getByLabelText(MESSAGES.rate).props.value).toBe("6.5");
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("tells a viewer they cannot edit", async () => {
    startServer({ role: "viewer" });
    await show(<MortgageEditScreen id="m1" />);
    expect(await screen.findByText(MESSAGES.viewOnlyHeading)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.saveEdit })).toBeNull();
  });
});

describe("adding a mortgage", () => {
  it("tells a viewer they cannot add", async () => {
    startServer({ role: "viewer" });
    await show(<MortgageFormScreen />);
    expect(await screen.findByText(MESSAGES.viewOnlyHeading)).toBeTruthy();
  });

  it("sends someone with no property to add one on the phone", async () => {
    startServer({ properties: [] });
    await show(<MortgageFormScreen />);
    expect(await screen.findByText(MESSAGES.noProperties)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.addProperty }));
    expect(mockPush).toHaveBeenCalledWith("/properties/new");
  });

  describe.each([[".", "250.5"], [",", "250,5"]] as const)("a read statement on a %s keypad", (separator, shown) => {
    it("fills the balance with the keypad's own decimal separator, and a typed 05 after it is refused, not read as 250,505 dollars", async () => {
      mockDecimalSeparator = separator;
      startServer();
      await show(<MortgageFormScreen />);
      await fireEvent.press(await screen.findByLabelText("Read the test statement"));
      const field = screen.getByLabelText(MESSAGES.balance);
      expect(field).toHaveDisplayValue(shown);
      await fireEvent.changeText(field, `${field.props.value}05`);
      await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
      expect(await screen.findByText("Use dollars and cents, or leave it blank.")).toBeTruthy();
    });
  });

  it("asks for the property before sending anything", async () => {
    const requests = startServer();
    await show(<MortgageFormScreen />);
    await fireEvent.changeText(await screen.findByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("radio", { name: "Fixed for the life of the loan" }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(MESSAGES.propertyRequired)).toBeTruthy();
    expect(requests.filter((r) => r.method?.toLowerCase() === "post")).toHaveLength(0);
  });

  it("says why when no rate type is chosen, and the group carries the same reason as its hint", async () => {
    const requests = startServer();
    await show(<MortgageFormScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.saveNew }));
    const reason = await screen.findByText("Pick whether the rate is fixed or adjustable.");
    expect(reason).toBeTruthy();
    expect(screen.getByLabelText(`${MESSAGES.rateType}, required`).props.accessibilityHint).toBe("Pick whether the rate is fixed or adjustable.");
    expect(requests.filter((r) => r.method?.toLowerCase() === "post")).toHaveLength(0);
  });

  it("adds the loan, then leaves", async () => {
    const requests = startServer();
    await show(<MortgageFormScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Property/));
    await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("radio", { name: "Fixed for the life of the loan" }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const post = requests.find((r) => r.method?.toLowerCase() === "post");
    expect(JSON.parse(String(post?.data))).toMatchObject({ property_id: "pr1", interest_rate: "6.5", rate_type: "fixed" });
  });

  it("keeps the fields locked while the screen slides away after the add", async () => {
    startServer();
    await show(<MortgageFormScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Property/));
    await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("radio", { name: "Fixed for the life of the loan" }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(screen.getByLabelText(MESSAGES.rate).props.editable).toBe(false);
    await fireEvent.press(screen.getByLabelText(/^Property/));
    expect(screen.queryByRole("radio", { name: "Oak Street" })).toBeNull();
  });

  it("warns that a failed create may have saved", async () => {
    startServer({ write: 500 });
    await show(<MortgageFormScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Property/));
    await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
    await fireEvent.changeText(screen.getByLabelText(MESSAGES.rate), "6.5");
    await fireEvent.press(screen.getByRole("radio", { name: "Fixed for the life of the loan" }));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(MESSAGES.createUnsure)).toBeTruthy();
  });
});
