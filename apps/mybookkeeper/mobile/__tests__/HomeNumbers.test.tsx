import { fireEvent, render, screen } from "@testing-library/react-native";
import type { SummaryResponse } from "@mybookkeeper/api-client/types/summary/summary";
import { Provider } from "react-redux";
import HomeNumbers from "../src/features/home/HomeNumbers";
import { TRANSACTION_PERIOD } from "../src/constants/transactionFilters";
import { store } from "../src/lib/store";
import type { HomeNumbersProps } from "../src/types/HomeNumbersProps";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: (path: string) => mockNavigate(path), push: jest.fn() },
  useIsFocused: () => true,
  useFocusEffect: (callback: () => void) => {
    const { useEffect } = jest.requireActual("react");
    useEffect(callback, [callback]);
  },
}));

const onShowEverything = jest.fn();
const onRetry = jest.fn().mockResolvedValue(undefined);
const summaryOf = (overrides: Partial<SummaryResponse>): SummaryResponse => ({
  revenue: 0,
  expenses: 0,
  profit: 0,
  by_category: {},
  by_property: [],
  by_month: [],
  by_month_expense: [],
  by_month_revenue: [],
  by_property_month: [],
  ...overrides,
});
const props = (overrides: Partial<HomeNumbersProps>): HomeNumbersProps => ({
  summary: undefined,
  period: TRANSACTION_PERIOD.THIS_MONTH,
  scope: {},
  isFiltered: false,
  isFetching: false,
  onShowEverything,
  onRetry,
  ...overrides,
});
const renderNumbers = (overrides: Partial<HomeNumbersProps>) =>
  render(
    <Provider store={store}>
      <HomeNumbers {...props(overrides)} />
    </Provider>,
  );

beforeEach(() => jest.clearAllMocks());

const fullSummary = summaryOf({
  revenue: 100,
  expenses: 40,
  profit: 60,
  by_category: { maintenance: 40 },
  by_property: [
    { property_id: "p1", name: "Maple House", revenue: 60, expenses: 20, profit: 40 },
    { property_id: "p2", name: "Oak Cottage", revenue: 40, expenses: 20, profit: 20 },
  ],
  by_month: [
    { month: "2026-01", revenue: 50, expenses: 20, profit: 30 },
    { month: "2026-02", revenue: 50, expenses: 20, profit: 30 },
  ],
});

const expectNumbersShown = () => {
  expect(screen.getByText("Approved transactions only.")).toBeTruthy();
  expect(screen.getByTestId("home-monthly-chart")).toBeTruthy();
  expect(screen.getByText("By property")).toBeTruthy();
  expect(screen.getByText("Where it went")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Explore all your numbers" })).toBeTruthy();
};

describe("HomeNumbers", () => {
  it("offers to show everything when the filters leave nothing", async () => {
    await renderNumbers({ summary: summaryOf({}), isFiltered: true });
    expect(screen.getByText("I don't have any numbers for this.")).toBeTruthy();
    expect(screen.getByText(/I only count approved transactions/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show everything" }));
    expect(onShowEverything).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Explore all your numbers" })).toBeNull();
  });

  it("shows the numbers, not the empty state, when filtered numbers are not empty", async () => {
    await renderNumbers({ summary: fullSummary, isFiltered: true, period: TRANSACTION_PERIOD.THIS_YEAR });
    expectNumbersShown();
    expect(screen.queryByText("I don't have any numbers for this.")).toBeNull();
  });

  it("shows the numbers, leading on to the full analysis", async () => {
    await renderNumbers({ summary: fullSummary, period: TRANSACTION_PERIOD.THIS_YEAR });
    expectNumbersShown();
    await fireEvent.press(screen.getByRole("button", { name: "Explore all your numbers" }));
    expect(mockNavigate).toHaveBeenCalledWith("/analytics/money");
  });

  it("shows an empty summary as numbers when no filter is on", async () => {
    await renderNumbers({ summary: summaryOf({}) });
    expect(screen.getByRole("button", { name: "Explore all your numbers" })).toBeTruthy();
    expect(screen.queryByText("I don't have any numbers for this.")).toBeNull();
  });

  it("keeps showing the numbers, not the skeleton, while a refetch is in flight", async () => {
    await renderNumbers({ summary: fullSummary, isFetching: true, period: TRANSACTION_PERIOD.THIS_YEAR });
    expectNumbersShown();
    expect(screen.queryByTestId("home-numbers-skeleton")).toBeNull();
  });

  it("shows a skeleton while fetching, with the chart skeleton only for a longer period", async () => {
    const view = await renderNumbers({ isFetching: true });
    expect(screen.getByTestId("home-numbers-skeleton")).toBeTruthy();
    expect(screen.getByTestId("home-categories-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("home-chart-skeleton")).toBeNull();
    await view.rerender(
      <Provider store={store}>
        <HomeNumbers {...props({ isFetching: true, period: TRANSACTION_PERIOD.THIS_YEAR })} />
      </Provider>,
    );
    expect(screen.getByTestId("home-chart-skeleton")).toBeTruthy();
  });

  it("says it couldn't load, not a skeleton, when nothing is loaded or loading, and retries", async () => {
    await renderNumbers({ summary: undefined, isFetching: false });
    expect(screen.getByText("I couldn't load this month's numbers.")).toBeTruthy();
    expect(screen.queryByTestId("home-numbers-skeleton")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
