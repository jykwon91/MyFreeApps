import api from "@platform/core/lib/api";
import { SHOWING_LAST_LOADED_MESSAGE } from "@platform/mobile";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { BENCHMARK_FORM_PROBLEMS } from "@mybookkeeper/api-client/constants/benchmarkForm";
import { MONEY_INPUT_MESSAGES } from "@mybookkeeper/api-client/constants/moneyInput";
import MarketPremiumScreen from "../src/features/insurance/MarketPremiumScreen";
import { aBenchmark, lastInsuranceWrite, startInsuranceServer } from "../test-support/insuranceServer";
import { renderInsurance, resetInsuranceStore } from "../test-support/renderInsurance";
import { SHOWN } from "@platform/mobile/test-support/shown";

let mockDecimalSeparator: "." | "," = ".";
// deviceDecimalSeparator reads the device locale through this.
jest.mock("@platform/core/utils/localeDecimalSeparator", () => ({ localeDecimalSeparator: () => mockDecimalSeparator }));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: () => true, push: jest.fn() } }));
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null),
}));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetInsuranceStore();
  jest.clearAllMocks();
  mockDecimalSeparator = ".";
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

function choose(buttonText: string) {
  return jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => buttons?.find((button) => button.text === buttonText)?.onPress?.());
}

async function fillAmounts(premium = "1200", coverage = "400000") {
  await fireEvent.changeText(await screen.findByLabelText("Annual premium (USD), required"), premium);
  await fireEvent.changeText(screen.getByLabelText("Dwelling coverage (USD), required"), coverage);
}

describe("market premium", () => {
  it("says nothing is recorded and offers to record one", async () => {
    startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    expect(await screen.findByText(/No market premium recorded/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Record a market premium" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove the market premium" })).toBeNull();
  });

  it("shows the recorded figure and flags a stale one", async () => {
    startInsuranceServer({ benchmark: aBenchmark({ is_stale: true }) });
    await renderInsurance(<MarketPremiumScreen />);
    expect(await screen.findByText("Comparing against")).toBeTruthy();
    expect(screen.getByText("Worth rechecking")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Update the market premium" })).toBeTruthy();
  });

  it("records a figure and says so", async () => {
    const server = startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fillAmounts();
    await fireEvent.changeText(screen.getByLabelText("Region"), "Houston, TX");
    await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
    expect(await screen.findByText("Market premium saved.")).toBeTruthy();
    expect(lastInsuranceWrite(server)).toMatchObject({
      route: "PUT /insurance-benchmarks",
      body: { annual_premium_cents: 120000, coverage_amount_cents: 40000000, region_label: "Houston, TX" },
    });
    expect(await screen.findByText("Comparing against")).toBeTruthy();
  });

  it("opens the sheet beside the scrolling page, not inside it, so a tap on Save is not spent closing the keyboard", async () => {
    startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    const page = await screen.findByTestId("market-premium");
    expect(page.props.keyboardShouldPersistTaps).toBe("handled");
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    expect(await screen.findByRole("button", { name: "Save market premium" })).toBeTruthy();
    expect(within(page).queryByRole("button", { name: "Save market premium" })).toBeNull();
  });

  it("reads a premium typed with a comma on a comma keypad and sends dollars and cents", async () => {
    mockDecimalSeparator = ",";
    const server = startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fillAmounts("1200,50", "$400.000");
    await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
    expect(await screen.findByText("Market premium saved.")).toBeTruthy();
    expect(lastInsuranceWrite(server)).toMatchObject({ body: { annual_premium_cents: 120050, coverage_amount_cents: 40000000 } });
  });

  describe.each([{ keypad: "." as const }, { keypad: "," as const }])("updating the premium on a $keypad keypad", ({ keypad }) => {
    const premium = `1200${keypad}50`;

    it("opens the premium with the keypad's own mark and saves it untouched as the same cents", async () => {
      mockDecimalSeparator = keypad;
      const server = startInsuranceServer({ benchmark: aBenchmark({ annual_premium_cents: 120050 }) });
      await renderInsurance(<MarketPremiumScreen />);
      await fireEvent.press(await screen.findByRole("button", { name: "Update the market premium" }));
      expect((await screen.findByLabelText("Annual premium (USD), required")).props.value).toBe(premium);
      await fireEvent.changeText(screen.getByLabelText("Region"), "Houston, TX");
      await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
      expect(await screen.findByText("Market premium saved.")).toBeTruthy();
      expect(lastInsuranceWrite(server)).toMatchObject({ body: { annual_premium_cents: 120050, coverage_amount_cents: 40000000 } });
    });

    it("opens a coverage stored with cents as it is and keeps those cents when only the region changes", async () => {
      mockDecimalSeparator = keypad;
      const server = startInsuranceServer({ benchmark: aBenchmark({ coverage_amount_cents: 40000050 }) });
      await renderInsurance(<MarketPremiumScreen />);
      await fireEvent.press(await screen.findByRole("button", { name: "Update the market premium" }));
      expect((await screen.findByLabelText("Dwelling coverage (USD), required")).props.value).toBe(`400000${keypad}5`);
      await fireEvent.changeText(screen.getByLabelText("Region"), "Houston, TX");
      await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
      expect(await screen.findByText("Market premium saved.")).toBeTruthy();
      expect(lastInsuranceWrite(server)).toMatchObject({ body: { coverage_amount_cents: 40000050 } });
    });

    it("refuses a third decimal typed after the opened premium instead of reading thousands", async () => {
      mockDecimalSeparator = keypad;
      const server = startInsuranceServer({ benchmark: aBenchmark({ annual_premium_cents: 30050 }) });
      await renderInsurance(<MarketPremiumScreen />);
      await fireEvent.press(await screen.findByRole("button", { name: "Update the market premium" }));
      const field = await screen.findByLabelText("Annual premium (USD), required");
      await fireEvent.changeText(field, `${field.props.value}5`);
      await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
      expect(await screen.findByText(MONEY_INPUT_MESSAGES.notDollarsAndCents(keypad), SHOWN)).toBeTruthy();
      expect(lastInsuranceWrite(server)).toBeNull();
    });
  });

  it("asks for both amounts instead of sending", async () => {
    const server = startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fireEvent.changeText(await screen.findByLabelText("Annual premium (USD), required"), "1200");
    await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
    expect(await screen.findByText(BENCHMARK_FORM_PROBLEMS.coverageRequired, SHOWN)).toBeTruthy();
    expect(lastInsuranceWrite(server)).toBeNull();
  });

  it.each([
    ["10000001", "400000", BENCHMARK_FORM_PROBLEMS.premiumTooHigh],
    ["1200", "1000000001", BENCHMARK_FORM_PROBLEMS.coverageTooHigh],
    ["1200.555", "400000", MONEY_INPUT_MESSAGES.notDollarsAndCents(".")],
  ])("points at premium %s / coverage %s and sends nothing", async (premium, coverage, message) => {
    const server = startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fillAmounts(premium, coverage);
    await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
    expect(await screen.findByText(message, SHOWN)).toBeTruthy();
    expect(lastInsuranceWrite(server)).toBeNull();
  });

  it("stops region, source and notes at the backend's limits", async () => {
    startInsuranceServer();
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    expect((await screen.findByLabelText("Region")).props.maxLength).toBe(120);
    expect(screen.getByLabelText("Where it came from").props.maxLength).toBe(255);
    expect(screen.getByLabelText("Notes").props.maxLength).toBe(5000);
  });

  it("starts an update from the stored figure", async () => {
    startInsuranceServer({ benchmark: aBenchmark() });
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Update the market premium" }));
    expect((await screen.findByLabelText("Annual premium (USD), required")).props.value).toBe("1200.00");
  });

  it("asks before throwing away an edit", async () => {
    startInsuranceServer();
    const alert = choose("Discard");
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fillAmounts();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(alert).toHaveBeenCalledWith("Discard your changes?", "I haven't saved them yet.", expect.any(Array), expect.anything());
    expect(screen.queryByRole("button", { name: "Save market premium" })).toBeNull();
  });

  it.each([
    [403, "You have view-only access, so I can't change the market premium."],
    [422, "I couldn't save that. Check the details and try again."],
    [500, "I couldn't save that. Want to try again?"],
    ["offline" as const, "I didn't get an answer, so I'm not sure that saved. Trying again is safe."],
  ])("a %s on save says %s and keeps the form", async (failure, message) => {
    startInsuranceServer({ failures: { "PUT /insurance-benchmarks": failure } });
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Record a market premium" }));
    await fillAmounts();
    await fireEvent.press(screen.getByRole("button", { name: "Save market premium" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText("Annual premium (USD), required").props.value).toBe("1200");
  });

  it("confirms before removing, then removes", async () => {
    const server = startInsuranceServer({ benchmark: aBenchmark() });
    const alert = choose("Remove the market premium");
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Remove the market premium" }));
    expect(alert).toHaveBeenCalledWith("Remove the market premium?", expect.any(String), expect.any(Array), expect.anything());
    expect(await screen.findByText("Market premium removed.")).toBeTruthy();
    expect(lastInsuranceWrite(server)?.route).toBe("DELETE /insurance-benchmarks");
    expect(await screen.findByText(/No market premium recorded/)).toBeTruthy();
  });

  it("keeps it when removal is cancelled", async () => {
    const server = startInsuranceServer({ benchmark: aBenchmark() });
    choose("Cancel");
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Remove the market premium" }));
    expect(lastInsuranceWrite(server)).toBeNull();
  });

  it.each([
    [403, "You have view-only access, so I can't change the market premium."],
    [404, "That market premium is already gone."],
    [500, "I couldn't remove that. Want to try again?"],
    ["offline" as const, "I didn't get an answer, so I'm not sure it was removed. Trying again is safe."],
  ])("a %s on remove says %s", async (failure, message) => {
    startInsuranceServer({ benchmark: aBenchmark(), failures: { "DELETE /insurance-benchmarks": failure } });
    choose("Remove the market premium");
    await renderInsurance(<MarketPremiumScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Remove the market premium" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText("Comparing against")).toBeTruthy();
  });

  it("shows a viewer the figure but no way to change it", async () => {
    startInsuranceServer({ role: "viewer", benchmark: aBenchmark() });
    await renderInsurance(<MarketPremiumScreen />);
    await screen.findByText("Comparing against");
    expect(screen.queryByRole("button", { name: "Update the market premium" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove the market premium" })).toBeNull();
  });

  it("keeps the figure and says so when a refresh fails", async () => {
    const server = startInsuranceServer({ benchmark: aBenchmark() });
    await renderInsurance(<MarketPremiumScreen />);
    await screen.findByText("Comparing against");
    expect(screen.queryByText(SHOWING_LAST_LOADED_MESSAGE)).toBeNull();
    server.failures["GET /insurance-benchmarks"] = "offline";
    await act(async () => {
      await screen.getByTestId("market-premium").props.refreshControl.props.onRefresh();
    });
    expect(await screen.findByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
    expect(screen.getByText("Comparing against")).toBeTruthy();
  });

  it("offers a retry when it won't load", async () => {
    startInsuranceServer({ failures: { "GET /insurance-benchmarks": 500 } });
    await renderInsurance(<MarketPremiumScreen />);
    expect(await screen.findByText("I couldn't load the market premium.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("shows a skeleton while loading", async () => {
    startInsuranceServer();
    api.defaults.adapter = ((config: { url?: string }) => (config.url === "/insurance-benchmarks" ? new Promise(() => undefined) : Promise.resolve({ data: [{ id: "w1", name: "Mine", org_role: "owner" }], status: 200, statusText: "", headers: {}, config }))) as never;
    await renderInsurance(<MarketPremiumScreen />);
    expect(await screen.findByTestId("market-premium-skeleton")).toBeTruthy();
  });
});
