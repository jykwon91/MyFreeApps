import { fireEvent, render, screen } from "@testing-library/react-native";
import WaitingBody from "../src/features/home/WaitingBody";
import type { WaitingBodyProps } from "../src/types/WaitingBodyProps";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ router: { navigate: (path: string) => mockNavigate(path) } }));

const onRetry = jest.fn();
const props = (overrides: Partial<WaitingBodyProps>): WaitingBodyProps => ({
  isLoading: false,
  isCaughtUp: false,
  transactionCount: 0,
  documentCount: 0,
  receiptCount: 0,
  paymentCount: 0,
  duplicateCount: 0,
  needsReauth: false,
  failedMessage: null,
  onRetry,
  ...overrides,
});

beforeEach(() => jest.clearAllMocks());

describe("WaitingBody", () => {
  it("shows a skeleton while loading, ahead of everything else", async () => {
    await render(<WaitingBody {...props({ isLoading: true, isCaughtUp: true, transactionCount: 2 })} />);
    expect(screen.getByLabelText("Loading what's waiting for you")).toBeTruthy();
    expect(screen.queryByText("You're all caught up.")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says all is caught up when nothing waits", async () => {
    await render(<WaitingBody {...props({ isCaughtUp: true })} />);
    expect(screen.getByText("You're all caught up.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a row for each kind of thing waiting, each opening its list", async () => {
    await render(
      <WaitingBody
        {...props({ transactionCount: 2, documentCount: 3, receiptCount: 4, paymentCount: 5, duplicateCount: 6, needsReauth: true })}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(6);
    await fireEvent.press(screen.getAllByRole("button")[0]);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it("shows only the rows that have something", async () => {
    await render(<WaitingBody {...props({ duplicateCount: 1 })} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("shows why a check failed, with a retry", async () => {
    await render(<WaitingBody {...props({ transactionCount: undefined, failedMessage: "I couldn't check your transactions." })} />);
    expect(screen.getByText("I couldn't check your transactions.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
