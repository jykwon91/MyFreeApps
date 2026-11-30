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

describe("HomeNumbers", () => {
  it("offers to show everything when the filters leave nothing", async () => {
    await renderNumbers({ summary: summaryOf({}), isFiltered: true });
    await fireEvent.press(screen.getByRole("button", { name: /clear|show/i }));
    expect(onShowEverything).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Explore all your numbers" })).toBeNull();
  });

  it("shows the numbers, leading on to the full analysis", async () => {
    await renderNumbers({ summary: summaryOf({ revenue: 10, profit: 10 }) });
    await fireEvent.press(screen.getByRole("button", { name: "Explore all your numbers" }));
    expect(mockNavigate).toHaveBeenCalledWith("/analytics/money");
  });

  it("shows an empty summary as numbers when no filter is on", async () => {
    await renderNumbers({ summary: summaryOf({}) });
    expect(screen.getByRole("button", { name: "Explore all your numbers" })).toBeTruthy();
  });

  it("shows a skeleton while fetching, with the chart skeleton only for a longer period", async () => {
    const view = await renderNumbers({ isFetching: true });
    expect(screen.getByTestId("home-numbers-skeleton")).toBeTruthy();
    expect(screen.queryByTestId("home-chart-skeleton")).toBeNull();
    await view.rerender(
      <Provider store={store}>
        <HomeNumbers {...props({ isFetching: true, period: TRANSACTION_PERIOD.THIS_YEAR })} />
      </Provider>,
    );
    expect(screen.getByTestId("home-chart-skeleton")).toBeTruthy();
  });

  it("says it couldn't load when nothing is loaded or loading, and retries", async () => {
    await renderNumbers({});
    expect(screen.getByText("I couldn't load this month's numbers.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
