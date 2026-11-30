import { fireEvent, render, screen } from "@testing-library/react-native";
import TransactionsEmptyList from "../src/features/transactions/TransactionsEmptyList";
import type { TransactionsEmptyListProps } from "../src/types/TransactionsEmptyListProps";

const onRetry = jest.fn();
const onClear = jest.fn();
const props = (overrides: Partial<TransactionsEmptyListProps>): TransactionsEmptyListProps => ({
  isLoadingFirst: false,
  hasError: false,
  isNarrowed: false,
  onRetry,
  onClear,
  ...overrides,
});

beforeEach(() => jest.clearAllMocks());

describe("TransactionsEmptyList", () => {
  it("shows the skeleton while the first load is in flight, even with an error or filters", async () => {
    await render(<TransactionsEmptyList {...props({ isLoadingFirst: true, hasError: true, isNarrowed: true })} />);
    expect(screen.queryByText("I couldn't load your transactions.")).toBeNull();
    expect(screen.queryByText("Nothing matches that")).toBeNull();
    expect(screen.queryByText("You're all caught up")).toBeNull();
  });

  it("offers a retry when loading failed, ahead of the filters message", async () => {
    await render(<TransactionsEmptyList {...props({ hasError: true, isNarrowed: true })} />);
    expect(screen.getByText("I couldn't load your transactions.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("offers to clear the filters when they match nothing", async () => {
    await render(<TransactionsEmptyList {...props({ isNarrowed: true })} />);
    expect(screen.getByText("Nothing matches that")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("says nothing is waiting when no filter is on", async () => {
    await render(<TransactionsEmptyList {...props({})} />);
    expect(screen.getByText("You're all caught up")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
