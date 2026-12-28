import { UTILITY_PLAN_PAGE_SIZE } from "@mybookkeeper/api-client/constants/utilityPlanPaging";
import { utilityPlansApi } from "@mybookkeeper/api-client/store/utilityPlansApi";
import type { UtilityPlanDetail } from "@mybookkeeper/api-client/types/utility/utility-plan-detail";
import type { UtilityPlanSummary } from "@mybookkeeper/api-client/types/utility/utility-plan-summary";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { SHOWING_LAST_LOADED_MESSAGE, ToastProvider } from "@platform/mobile";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { Provider } from "react-redux";
import { UTILITY_PLAN_MESSAGES } from "../src/constants/utilityPlans";
import { planChip, planFacts, planTermNote } from "../src/features/utilityPlans/utilityPlanDisplay";
import UtilityPlanDetailScreen from "../src/features/utilityPlans/UtilityPlanDetailScreen";
import UtilityPlansScreen from "../src/features/utilityPlans/UtilityPlansScreen";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aUtilityPlanDetail as aPlan } from "../test-support/aUtilityPlanDetail";
import { aUtilityPlanSummary } from "../test-support/aUtilityPlanSummary";
import { startUtilityServer } from "../test-support/utilityPlansServer";

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock("expo-router", () => ({
  useIsFocused: () => false, useFocusEffect: () => undefined,
  router: { push: (path: string) => mockPush(path), back: () => mockBack(), canGoBack: () => true },
}));

const originalAdapter = api.defaults.adapter;

const NOTHING_RECORDED: Partial<UtilityPlanDetail> = {
  account_number: null,
  energy_charge_cents_per_kwh: null,
  tdu_charge_cents_per_kwh: null,
  avg_price_cents_per_kwh_at_1000: null,
  monthly_base_charge_cents: null,
  term_months: null,
  service_start_date: null,
  term_end_date: null,
  early_termination_fee_cents: null,
  has_bill_credit: false,
  bill_credit_amount_cents: null,
  bill_credit_threshold_kwh: null,
  min_usage_fee_cents: null,
  min_usage_threshold_kwh: null,
  notes: null,
};

function startServer(list: unknown, detail: unknown = aPlan()) {
  return startUtilityServer({ list, detail });
}

function aPage(items: UtilityPlanSummary[], hasMore = false) {
  return { items, total: items.length, has_more: hasMore };
}

async function show(element: ReactElement) {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>{element}</ToastProvider>
    </Provider>,
  );
}

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  mockPush.mockClear();
  mockBack.mockClear();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

describe("planChip", () => {
  const today = "2026-03-10";
  it("counts from the phone's date, not the server's", () => {
    expect(planChip(aUtilityPlanSummary({ term_end_date: "2026-03-19", days_until_term_end: 10 }), today)).toBe("Ends in 9 days");
    expect(planChip(aUtilityPlanSummary({ renewal_status: "expired", term_end_date: "2026-03-10", days_until_term_end: -1 }), today)).toBe("Ends today");
    expect(planChip(aUtilityPlanSummary({ renewal_status: "expiring_soon", term_end_date: "2026-03-09", days_until_term_end: 0 }), today)).toBe("Lapsed 1 day ago");
  });

  it("warns as soon as the window opens, even on an answer loaded before it did", () => {
    expect(planChip(aUtilityPlanSummary({ renewal_status: "active", term_end_date: "2026-04-24" }), today)).toBe("Ends in 45 days");
    expect(planChip(aUtilityPlanSummary({ renewal_status: "active", term_end_date: "2026-04-25" }), today)).toBeNull();
  });

  it("stays quiet on a plan with nothing to act on", () => {
    expect(planChip(aUtilityPlanSummary({ term_end_date: "2099-06-30" }), today)).toBeNull();
    expect(planChip(aUtilityPlanSummary({ term_end_date: null }), today)).toBeNull();
    expect(planChip(aUtilityPlanSummary({ rate_type: "regulated", term_end_date: "2026-03-01" }), today)).toBeNull();
  });

  it("never calls a past plan lapsed", () => {
    expect(planChip(aUtilityPlanSummary({ is_current: false, renewal_status: "expired", term_end_date: "2025-01-01" }), today)).toBe("Past plan");
  });
});

describe("planTermNote", () => {
  it("only says there's no term when that's true", () => {
    expect(planTermNote(aUtilityPlanSummary({ rate_type: "regulated", term_end_date: null }))).toBe(UTILITY_PLAN_MESSAGES.noFixedTerm);
    expect(planTermNote(aUtilityPlanSummary({ term_end_date: null }))).toBe("No term end recorded");
  });

  it("stays out of the way when the date is there or the plan is over", () => {
    expect(planTermNote(aUtilityPlanSummary({ rate_type: "regulated", term_end_date: "2027-06-30" }))).toBeNull();
    expect(planTermNote(aUtilityPlanSummary({ is_current: false, term_end_date: null }))).toBeNull();
  });
});

describe("planFacts", () => {
  const value = (plan: UtilityPlanDetail, label: string) => planFacts(plan).find((fact) => fact.label === label)?.value;

  it("keeps rates in cents per kWh and flat amounts in dollars", () => {
    const plan = aPlan();
    expect(value(plan, UTILITY_PLAN_MESSAGES.averageAt1000)).toBe("13.9¢/kWh");
    expect(value(plan, UTILITY_PLAN_MESSAGES.deliveryCharge)).toBe("5.3509¢/kWh");
    expect(value(plan, UTILITY_PLAN_MESSAGES.baseCharge)).toBe("$4.95");
    expect(value(plan, UTILITY_PLAN_MESSAGES.earlyTerminationFee)).toBe("$150.00");
    expect(value(plan, UTILITY_PLAN_MESSAGES.billCredit)).toBe("$100.00 at 1,000 kWh");
    expect(value(plan, UTILITY_PLAN_MESSAGES.minimumUsageFee)).toBe("$9.95 under 500 kWh");
  });

  it("gives internet its own facts", () => {
    const plan = aPlan({
      ...NOTHING_RECORDED,
      service_type: "internet",
      post_promo_monthly_cents: 7999,
      equipment_fee_monthly_cents: 1500,
      download_mbps: 500,
      upload_mbps: 20,
      data_cap_gb: 1200,
    });
    expect(planFacts(plan)).toEqual([
      { label: UTILITY_PLAN_MESSAGES.afterPromo, value: "$79.99/mo" },
      { label: UTILITY_PLAN_MESSAGES.equipmentFee, value: "$15.00/mo" },
      { label: UTILITY_PLAN_MESSAGES.download, value: "500 Mbps" },
      { label: UTILITY_PLAN_MESSAGES.upload, value: "20 Mbps" },
      { label: UTILITY_PLAN_MESSAGES.dataCap, value: "1200 GB" },
    ]);
  });

  it("shows a real zero, and a bill credit only when the plan has one", () => {
    const plan = aPlan({ early_termination_fee_cents: 0, has_bill_credit: false });
    expect(value(plan, UTILITY_PLAN_MESSAGES.earlyTerminationFee)).toBe("$0.00");
    expect(value(plan, UTILITY_PLAN_MESSAGES.billCredit)).toBeUndefined();
  });

  it("is empty when nothing is recorded", () => {
    expect(planFacts(aPlan(NOTHING_RECORDED))).toEqual([]);
  });
});

describe("UtilityPlansScreen", () => {
  it("shows a skeleton while the first answer is on its way", async () => {
    startServer("hold");
    await show(<UtilityPlansScreen />);
    expect(await screen.findByTestId("utility-plans-skeleton")).toBeTruthy();
  });

  it("opens a plan, and never shows an account number", async () => {
    startServer(aPage([aUtilityPlanSummary()]));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Electricity");
    expect(screen.getByText("Reliant · Secure 12")).toBeTruthy();
    expect(screen.getByText("Fixed · 13.9¢/kWh at 1,000 kWh")).toBeTruthy();
    expect(screen.queryByText(/4944/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Oak Street · Electricity, Reliant · Secure 12, Fixed · 13.9¢/kWh at 1,000 kWh" }));
    expect(mockPush).toHaveBeenCalledWith("/utility-plans/u1");
  });

  it("loads the next page when the list is scrolled to the end, so a plan past the first page shows", async () => {
    const server = startServer(aPage([aUtilityPlanSummary()], true));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Electricity");
    expect(server.listParams).toMatchObject({ limit: UTILITY_PLAN_PAGE_SIZE, offset: 0 });
    expect(screen.queryByText("Oak Street · Water")).toBeNull();
    server.list = aPage([aUtilityPlanSummary({ id: "u2", service_type: "water" })]);
    await act(async () => {
      await screen.getByTestId("utility-plans-list").props.onEndReached();
    });
    await screen.findByText("Oak Street · Water");
    expect(server.listParams).toMatchObject({ limit: UTILITY_PLAN_PAGE_SIZE, offset: UTILITY_PLAN_PAGE_SIZE });
    expect(screen.getByText("Oak Street · Electricity")).toBeTruthy();
  });

  it("asks the server for the most urgent renewals first and shows its order as is, across pages", async () => {
    const lapsed = aUtilityPlanSummary({ id: "u1", service_type: "water", term_end_date: "2000-01-01", renewal_status: "expired" });
    const past = aUtilityPlanSummary({ id: "u2", service_type: "internet", is_current: false, term_end_date: "1999-01-01" });
    const server = startServer(aPage([lapsed, past], true));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Water");
    expect(server.listParams).toMatchObject({ sort: "renewal", offset: 0 });
    // A plan the server puts on page 2 stays below what's already showing, whatever its date.
    server.list = aPage([aUtilityPlanSummary({ id: "u3", service_type: "electricity", term_end_date: "1990-01-01", renewal_status: "expired" })]);
    await act(async () => {
      await screen.getByTestId("utility-plans-list").props.onEndReached();
    });
    await screen.findByText("Oak Street · Electricity");
    expect(server.listParams).toMatchObject({ sort: "renewal", offset: UTILITY_PLAN_PAGE_SIZE });
    const shown = screen.getByTestId("utility-plans-list").props.data as UtilityPlanSummary[];
    expect(shown.map((plan) => plan.id)).toEqual(["u1", "u2", "u3"]);
  });

  it("invites a writer to add the first plan", async () => {
    startServer(aPage([]));
    await show(<UtilityPlansScreen />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.noneHeading);
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.add }));
    expect(mockPush).toHaveBeenCalledWith("/utility-plans/new");
  });

  it("offers a writer Add above a list that already has plans", async () => {
    startServer(aPage([aUtilityPlanSummary()]));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Electricity");
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.add }));
    expect(mockPush).toHaveBeenCalledWith("/utility-plans/new");
  });

  it("gives a viewer nothing to add and says why", async () => {
    startUtilityServer({ role: "viewer", list: aPage([]) });
    await show(<UtilityPlansScreen />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.noneViewOnlyBody);
    expect(screen.queryByRole("button", { name: UTILITY_PLAN_MESSAGES.add })).toBeNull();
  });

  it("shows what needs attention at a glance and opens each drill-down", async () => {
    startUtilityServer({
      list: aPage([aUtilityPlanSummary()]),
      alerts: { window_days: 45, expired: [], expiring_soon: [], total_needing_attention: 2 },
      comparison: { material_gap_pct: 10, above_market: [], not_compared: [], total_above_market: 1, has_stale_benchmark: false },
      benchmarks: [{ id: "b1", service_type: "electricity", rate_cents_per_kwh: "11.0000", monthly_cents: null, source: null, observed_on: "2026-01-01", notes: null, is_stale: false, created_at: "", updated_at: "" }],
    });
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Electricity");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Renewals/ })).toBeTruthy());
    await fireEvent.press(await screen.findByRole("button", { name: "Renewals, 2" }));
    expect(mockPush).toHaveBeenLastCalledWith("/utility-plans/renewals");
    await fireEvent.press(await screen.findByRole("button", { name: "Rate check, 1" }));
    expect(mockPush).toHaveBeenLastCalledWith("/utility-plans/rate-check");
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.glanceBetterPlans }));
    expect(mockPush).toHaveBeenLastCalledWith("/utility-plans/better");
    await fireEvent.press(await screen.findByRole("button", { name: "Market rates, 1" }));
    expect(mockPush).toHaveBeenLastCalledWith("/utility-plans/market-rates");
  });

  it("leaves renewals and the rate check out of the glance when there are no plans to look at", async () => {
    startUtilityServer({ list: aPage([]) });
    await show(<UtilityPlansScreen />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.noneHeading);
    expect(screen.queryByRole("button", { name: /^Renewals/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Rate check/ })).toBeNull();
    expect(screen.queryByText(UTILITY_PLAN_MESSAGES.glanceClear)).toBeNull();
    expect(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.glanceBetterPlans })).toBeTruthy();
  });

  it("says no rate is recorded, not all clear, when nothing was checked against", async () => {
    startUtilityServer({
      list: aPage([aUtilityPlanSummary()]),
      comparison: { material_gap_pct: 10, above_market: [], not_compared: [], total_above_market: 0, has_stale_benchmark: false },
      benchmarks: [],
    });
    await show(<UtilityPlansScreen />);
    expect(await screen.findByRole("button", { name: `Rate check, ${UTILITY_PLAN_MESSAGES.glanceNoRate}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Rate check, ${UTILITY_PLAN_MESSAGES.glanceClear}` })).toBeNull();
  });

  it("narrows by service from the filter sheet, and says when nothing matches", async () => {
    const server = startServer(aPage([aUtilityPlanSummary(), aUtilityPlanSummary({ id: "u2", service_type: "water", provider_name: "City" })]));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Water");
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterButton }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Water" }));
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterDone }));
    await screen.findByText("Oak Street · Water");
    expect(screen.queryByText("Oak Street · Electricity")).toBeNull();
    expect(server.listParams).toMatchObject({ service_type: "water", offset: 0 });
    await fireEvent.press(screen.getByRole("button", { name: `${UTILITY_PLAN_MESSAGES.filterButton}: Water` }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Internet" }));
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterDone }));
    await screen.findByText(UTILITY_PLAN_MESSAGES.noMatches);
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterClear }));
    await screen.findByText("Oak Street · Electricity");
  });

  it("asks the server for only the plans that need renewing", async () => {
    const server = startServer(aPage([aUtilityPlanSummary(), aUtilityPlanSummary({ id: "u2", service_type: "water", term_end_date: "2000-01-01", renewal_status: "expired" })]));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Water");
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterButton }));
    await fireEvent.press(await screen.findByLabelText(UTILITY_PLAN_MESSAGES.needsRenewing));
    await fireEvent.press(screen.getByRole("button", { name: UTILITY_PLAN_MESSAGES.filterDone }));
    await screen.findByText("Oak Street · Water");
    expect(screen.queryByText("Oak Street · Electricity")).toBeNull();
    expect(server.listParams).toMatchObject({ needs_renewal: true, offset: 0 });
  });

  it("offers a retry when the first load fails, and recovers", async () => {
    const server = startServer("fail");
    await show(<UtilityPlansScreen />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.couldntLoadList);
    expect(screen.queryByText(UTILITY_PLAN_MESSAGES.noneHeading)).toBeNull();
    server.list = aPage([aUtilityPlanSummary()]);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Oak Street · Electricity");
  });

  it("keeps what it had and says so when a pull to refresh fails", async () => {
    const server = startServer(aPage([aUtilityPlanSummary()]));
    await show(<UtilityPlansScreen />);
    await screen.findByText("Oak Street · Electricity");
    server.list = "fail";
    await act(async () => {
      await screen.getByTestId("utility-plans-list").props.refreshControl.props.onRefresh();
    });
    await screen.findByText(SHOWING_LAST_LOADED_MESSAGE);
    expect(screen.getByText("Oak Street · Electricity")).toBeTruthy();
  });
});

describe("UtilityPlanDetailScreen", () => {
  it("shows a skeleton while the first answer is on its way", async () => {
    startServer(aPage([]), "hold");
    await show(<UtilityPlanDetailScreen id="u1" />);
    expect(await screen.findByTestId("utility-plan-detail-skeleton")).toBeTruthy();
  });

  it("shows the plan, with the account number hidden until asked", async () => {
    startServer(aPage([]));
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText("Oak Street · Electricity");
    for (const text of ["Jun 30, 2099", "1 year", "$150.00", "Autopay on", "•••• 4944"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.queryByText("1234564944")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show the full account number" }));
    expect(screen.getByText("1234564944")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Hide the full account number" }));
    expect(screen.queryByText("1234564944")).toBeNull();
  });

  it("hides the account number again on leaving the app", async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
    startServer(aPage([]));
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText("•••• 4944");
    await fireEvent.press(screen.getByRole("button", { name: "Show the full account number" }));
    expect(screen.getByText("1234564944")).toBeTruthy();
    await act(async () => {
      listeners.forEach((listener) => listener("inactive"));
    });
    expect(screen.queryByText("1234564944")).toBeNull();
    expect(screen.getByText("•••• 4944")).toBeTruthy();
  });

  it("says a regulated plan has no fixed term instead of calling it expired", async () => {
    startServer(aPage([]), aPlan({ ...NOTHING_RECORDED, rate_type: "regulated", renewal_status: "not_applicable", days_until_term_end: null }));
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.noFixedTerm);
    expect(screen.queryByText(/Lapsed|Expired/)).toBeNull();
    expect(screen.queryByText(UTILITY_PLAN_MESSAGES.accountNumber)).toBeNull();
    expect(screen.queryByText(UTILITY_PLAN_MESSAGES.notes)).toBeNull();
  });

  it("says when the plan is gone, and offers a way back", async () => {
    startServer(aPage([]), "gone");
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.cantFind);
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("offers a retry when it couldn't load, and recovers", async () => {
    const server = startServer(aPage([]), "fail");
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText(UTILITY_PLAN_MESSAGES.couldntLoadOne);
    server.detail = aPlan();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Oak Street · Electricity");
  });

  it("keeps what it had when a reload fails", async () => {
    const server = startServer(aPage([]));
    await show(<UtilityPlanDetailScreen id="u1" />);
    await screen.findByText("Oak Street · Electricity");
    server.detail = "fail";
    await act(async () => {
      await store.dispatch(utilityPlansApi.endpoints.getUtilityPlanById.initiate("u1", { forceRefetch: true }));
    });
    await screen.findByText(SHOWING_LAST_LOADED_MESSAGE);
    expect(screen.getByText("Oak Street · Electricity")).toBeTruthy();
  });
});
