import { labelStartingWith } from "../test-support/labelStartingWith";
import { UTILITY_PLAN_FORM_PROBLEMS } from "@mybookkeeper/api-client/constants/utilityPlanForm";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { UTILITY_PLAN_FORM_MESSAGES as MESSAGES } from "../src/constants/utilityPlanForm";
import { UTILITY_PLAN_MESSAGES } from "../src/constants/utilityPlans";
import UtilityPlanDetailScreen from "../src/features/utilityPlans/UtilityPlanDetailScreen";
import UtilityPlanEditScreen from "../src/features/utilityPlans/UtilityPlanEditScreen";
import UtilityPlanFormScreen from "../src/features/utilityPlans/UtilityPlanFormScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aUtilityPlanDetail } from "../test-support/aUtilityPlanDetail";
import { holdWrites } from "../test-support/holdWrites";
import { startUtilityServer, writesTo } from "../test-support/utilityPlansServer";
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

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  mockDecimalSeparator = ".";
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
  mockPreventRemove.active = false;
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function show(element: ReactElement) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{element}</ToastProvider>
    </Provider>,
  );
}

async function pickOakStreet() {
  await fireEvent.press(await screen.findByLabelText(/^Property/));
  await fireEvent.press(await screen.findByRole("radio", { name: "Oak Street" }));
}

describe("adding a utility plan", () => {
  it("tells a viewer they cannot add", async () => {
    startUtilityServer({ role: "viewer" });
    await show(<UtilityPlanFormScreen />);
    expect(await screen.findByText(MESSAGES.viewOnlyHeading)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MESSAGES.saveNew })).toBeNull();
  });

  it("sends someone with no property to add one on the phone", async () => {
    startUtilityServer({ properties: [] });
    await show(<UtilityPlanFormScreen />);
    expect(await screen.findByText(MESSAGES.noProperties)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.addProperty }));
    expect(mockPush).toHaveBeenCalledWith("/properties/new");
  });

  it("asks for the property and the provider before sending anything", async () => {
    const server = startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(MESSAGES.propertyRequired)).toBeTruthy();
    expect(screen.getByText("Provider is required.", SHOWN)).toBeTruthy();
    expect(writesTo(server, "post")).toHaveLength(0);
  });

  it("types the account number exactly, and brings up number pads for money and months", async () => {
    startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    const account = await screen.findByLabelText(MESSAGES.accountNumber);
    expect(account.props).toMatchObject({ autoCapitalize: "none", autoCorrect: false, autoComplete: "off", textContentType: "none" });
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.monthlyBase)).props.keyboardType).toBe("decimal-pad");
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.termMonths)).props.keyboardType).toBe("number-pad");
  });

  it("adds the plan with money in cents and rates as typed, then leaves", async () => {
    const server = startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.energyCharge)), "8.5");
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.monthlyBase)), "4.95");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writesTo(server, "post")[0].data))).toMatchObject({
      property_id: "pr1",
      service_type: "electricity",
      provider_name: "Reliant",
      energy_charge_cents_per_kwh: "8.5",
      monthly_base_charge_cents: 495,
    });
    expect(await screen.findByText(MESSAGES.added)).toBeTruthy();
  });

  it("saves a base charge typed with a decimal comma as 1250 cents, and shows the comma in the refusal example", async () => {
    mockDecimalSeparator = ",";
    const server = startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    const base = screen.getByLabelText(labelStartingWith(MESSAGES.monthlyBase));
    await fireEvent.changeText(base, "12,50x");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(UTILITY_PLAN_FORM_PROBLEMS.notDollars(","), SHOWN)).toBeTruthy();
    expect(writesTo(server, "post")).toHaveLength(0);
    await fireEvent.changeText(base, "12,50");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writesTo(server, "post")[0].data))).toMatchObject({ monthly_base_charge_cents: 1250 });
  });

  it("saves rates typed with a decimal comma as the rates that were typed", async () => {
    mockDecimalSeparator = ",";
    const server = startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    const energy = screen.getByLabelText(labelStartingWith(MESSAGES.energyCharge));
    await fireEvent.changeText(energy, "11,5,0");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(UTILITY_PLAN_FORM_PROBLEMS.notRate(","), SHOWN)).toBeTruthy();
    expect(writesTo(server, "post")).toHaveLength(0);
    await fireEvent.changeText(energy, "11,5");
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.tduCharge)), "5,3509");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writesTo(server, "post")[0].data))).toMatchObject({
      energy_charge_cents_per_kwh: "11.5",
      tdu_charge_cents_per_kwh: "5.3509",
    });
  });

  it("guards leaving once something changed", async () => {
    startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    const provider = await screen.findByLabelText(labelStartingWith(MESSAGES.provider));
    expect(mockPreventRemove.active).toBe(false);
    await fireEvent.changeText(provider, "Reliant");
    expect(mockPreventRemove.active).toBe(true);
  });

  it("shows busy on the button at once and ignores a second press while saving", async () => {
    startUtilityServer();
    holdWrites();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(MESSAGES.saving)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saving }));
    expect(screen.getByText(MESSAGES.saving)).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("warns that a failed add may have saved, and keeps the typing", async () => {
    startUtilityServer({ write: 500 });
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(/I'm not sure that saved/)).toBeTruthy();
    expect(screen.queryByText(/raw server text/, SHOWN)).toBeNull();
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.provider)).props.value).toBe("Reliant");
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("says the property is gone, not the plan, when the add finds nothing", async () => {
    startUtilityServer({ write: 404 });
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findByText(MESSAGES.goneProperty)).toBeTruthy();
    expect(screen.queryByText(/can't find that utility plan/)).toBeNull();
  });

  it("locks the date buttons while the plan is saving", async () => {
    startUtilityServer();
    holdWrites();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    expect(screen.getByRole("button", { name: /choose service start/i })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    await screen.findByText(MESSAGES.saving);
    expect(screen.getByRole("button", { name: /choose service start/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /choose term ends/i })).toBeDisabled();
  });

  it("asks for the bill credit details once the switch is on", async () => {
    const server = startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await pickOakStreet();
    await fireEvent.changeText(screen.getByLabelText(labelStartingWith(MESSAGES.provider)), "Reliant");
    await fireEvent.press(screen.getByLabelText(MESSAGES.hasBillCredit));
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveNew }));
    expect(await screen.findAllByText(/credit/i)).not.toHaveLength(0);
    expect(writesTo(server, "post")).toHaveLength(0);
  });

  it("switches to the internet fields when the service is internet", async () => {
    startUtilityServer();
    await show(<UtilityPlanFormScreen />);
    await fireEvent.press(await screen.findByLabelText(labelStartingWith(MESSAGES.service)));
    await fireEvent.press(await screen.findByRole("radio", { name: "Internet" }));
    expect(await screen.findByLabelText(labelStartingWith(MESSAGES.download))).toBeTruthy();
    expect(screen.queryByLabelText(labelStartingWith(MESSAGES.minUsageFee))).toBeNull();
  });
});

describe("editing a utility plan", () => {
  it("tells a viewer they cannot edit", async () => {
    startUtilityServer({ role: "viewer", detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    expect(await screen.findByText(MESSAGES.viewOnlyHeading)).toBeTruthy();
  });

  it("says when the plan is gone", async () => {
    startUtilityServer({ detail: "gone" });
    await show(<UtilityPlanEditScreen id="u1" />);
    expect(await screen.findByText(UTILITY_PLAN_MESSAGES.cantFind)).toBeTruthy();
  });

  it("saves a changed provider, says so, and leaves", async () => {
    const server = startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    await fireEvent.changeText(await screen.findByLabelText(labelStartingWith(MESSAGES.provider)), "Direct Energy");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writesTo(server, "patch")[0].data))).toMatchObject({ provider_name: "Direct Energy" });
    expect(await screen.findByText(MESSAGES.updated)).toBeTruthy();
  });

  it("will not send an unreadable fee, which would wipe the stored one", async () => {
    const server = startUtilityServer({ detail: aUtilityPlanDetail({ early_termination_fee_cents: 15000 }) });
    await show(<UtilityPlanEditScreen id="u1" />);
    const fee = await screen.findByLabelText(labelStartingWith(MESSAGES.earlyTerminationFee));
    expect(fee.props.value).toBe("150.00");
    await fireEvent.changeText(fee, "1.50.");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(UTILITY_PLAN_FORM_PROBLEMS.notDollars("."), SHOWN)).toBeTruthy();
    expect(writesTo(server, "patch")).toHaveLength(0);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("will not send a term that ends before the service starts or a rate the server caps", async () => {
    const server = startUtilityServer({ detail: aUtilityPlanDetail({ service_start_date: "2026-03-01", term_end_date: "2026-01-01" }) });
    await show(<UtilityPlanEditScreen id="u1" />);
    const energy = await screen.findByLabelText(labelStartingWith(MESSAGES.energyCharge));
    await fireEvent.changeText(energy, "1500");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(UTILITY_PLAN_FORM_PROBLEMS.endBeforeStart)).toBeTruthy();
    expect(screen.getByText(UTILITY_PLAN_FORM_PROBLEMS.rateTooHigh("."), SHOWN)).toBeTruthy();
    expect(writesTo(server, "patch")).toHaveLength(0);
  });

  it.each([
    [403, "You have view-only access, so I can't save this."],
    [404, "I can't find that utility plan anymore. It may have been deleted."],
    [422, "Something in there isn't right. Check the fields and try again."],
    [500, "I didn't get an answer, so I'm not sure that saved. Trying again is safe."],
    ["offline", "I didn't get an answer, so I'm not sure that saved. Trying again is safe."],
  ] as const)("keeps the typing and shows fixed copy for %s", async (write, copy) => {
    startUtilityServer({ detail: aUtilityPlanDetail(), write });
    await show(<UtilityPlanEditScreen id="u1" />);
    await fireEvent.changeText(await screen.findByLabelText(labelStartingWith(MESSAGES.provider)), "Direct Energy");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(copy)).toBeTruthy();
    expect(screen.queryByText(/raw server text/, SHOWN)).toBeNull();
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.provider)).props.value).toBe("Direct Energy");
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe.each([
  { keypad: "." as const },
  { keypad: "," as const },
])("editing a saved plan on a $keypad keypad", ({ keypad }) => {
  const money = (whole: string, cents: string) => `${whole}${keypad}${cents}`;

  it("opens every dollar amount with the keypad's own mark and does not count it as a change", async () => {
    mockDecimalSeparator = keypad;
    startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    expect((await screen.findByLabelText(labelStartingWith(MESSAGES.earlyTerminationFee))).props.value).toBe(money("150", "00"));
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.monthlyBase)).props.value).toBe(money("4", "95"));
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.minUsageFee)).props.value).toBe(money("9", "95"));
    expect(mockPreventRemove.active).toBe(false);
  });

  it("opens the per-kWh rates with the keypad's own mark", async () => {
    mockDecimalSeparator = keypad;
    startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    expect((await screen.findByLabelText(labelStartingWith(MESSAGES.energyCharge))).props.value).toBe(`8${keypad}5`);
    expect(screen.getByLabelText(labelStartingWith(MESSAGES.tduCharge)).props.value).toBe(`5${keypad}3509`);
  });

  it("saves a changed provider with every stored amount and rate exactly as it was", async () => {
    mockDecimalSeparator = keypad;
    const server = startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    await fireEvent.changeText(await screen.findByLabelText(labelStartingWith(MESSAGES.provider)), "Direct Energy");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(JSON.parse(String(writesTo(server, "patch")[0].data))).toMatchObject({
      provider_name: "Direct Energy",
      monthly_base_charge_cents: 495,
      early_termination_fee_cents: 15000,
      min_usage_fee_cents: 995,
      bill_credit_amount_cents: 10000,
      energy_charge_cents_per_kwh: "8.5",
      tdu_charge_cents_per_kwh: "5.3509",
    });
  });

  it("refuses a third decimal typed after the opened fee instead of reading it as thousands", async () => {
    mockDecimalSeparator = keypad;
    const server = startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanEditScreen id="u1" />);
    const fee = await screen.findByLabelText(labelStartingWith(MESSAGES.earlyTerminationFee));
    await fireEvent.changeText(fee, `${fee.props.value}5`);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.saveEdit }));
    expect(await screen.findByText(UTILITY_PLAN_FORM_PROBLEMS.notDollars(keypad), SHOWN)).toBeTruthy();
    expect(writesTo(server, "patch")).toHaveLength(0);
  });
});

describe("the plan screen's actions", () => {
  it("gives a viewer no way to change or remove the plan", async () => {
    startUtilityServer({ role: "viewer", detail: aUtilityPlanDetail() });
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText("Oak Street · Electricity");
    expect(screen.queryByRole("button", { name: UTILITY_PLAN_MESSAGES.edit })).toBeNull();
    expect(screen.queryByRole("button", { name: UTILITY_PLAN_MESSAGES.remove })).toBeNull();
  });

  it("opens the editor for a writer", async () => {
    startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanDetailScreen id="u1" />);
    await fireEvent.press(await screen.findByRole("button", { name: UTILITY_PLAN_MESSAGES.edit }));
    expect(mockPush).toHaveBeenCalledWith("/utility-plans/u1/edit");
  });

  it("asks before removing, then removes and leaves", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const server = startUtilityServer({ detail: aUtilityPlanDetail() });
    await show(<UtilityPlanDetailScreen id="u1" />);
    await fireEvent.press(await screen.findByRole("button", { name: UTILITY_PLAN_MESSAGES.remove }));
    expect(writesTo(server, "delete")).toHaveLength(0);
    const buttons = alert.mock.calls[0][2] ?? [];
    await buttons.find((button) => button.text === "Remove")?.onPress?.();
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(writesTo(server, "delete")[0].url).toBe("/utility-plans/u1");
    expect(await screen.findByText(UTILITY_PLAN_MESSAGES.removed)).toBeTruthy();
  });

  it("treats a plan that was already removed as removed", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    startUtilityServer({ detail: aUtilityPlanDetail(), write: 404 });
    await show(<UtilityPlanDetailScreen id="u1" />);
    await fireEvent.press(await screen.findByRole("button", { name: UTILITY_PLAN_MESSAGES.remove }));
    await (alert.mock.calls[0][2] ?? []).find((button) => button.text === "Remove")?.onPress?.();
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await screen.findByText(UTILITY_PLAN_MESSAGES.alreadyRemoved)).toBeTruthy();
  });

  it("keeps the plan and says it isn't sure when the remove's answer is lost", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    startUtilityServer({ detail: aUtilityPlanDetail(), write: 500 });
    await show(<UtilityPlanDetailScreen id="u1" />);
    await fireEvent.press(await screen.findByRole("button", { name: UTILITY_PLAN_MESSAGES.remove }));
    await (alert.mock.calls[0][2] ?? []).find((button) => button.text === "Remove")?.onPress?.();
    expect(await screen.findByText("I didn't get an answer, so I'm not sure that utility plan was deleted. Trying again is safe.")).toBeTruthy();
    expect(screen.queryByText(/raw server text/, SHOWN)).toBeNull();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
