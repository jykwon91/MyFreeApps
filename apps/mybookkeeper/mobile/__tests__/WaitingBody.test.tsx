import { fireEvent, render, screen } from "@testing-library/react-native";
import { DOCUMENTS_NEEDING_A_LOOK_LINK, INTEGRATIONS_LINK, PAYMENT_REVIEW_LINK, RECEIPTS_LINK } from "../src/constants/home";
import { DUPLICATES_LINK } from "../src/constants/duplicates";
import { NO_FILTERS, TRANSACTION_VIEW } from "../src/constants/transactionFilters";
import { transactionsLink } from "../src/features/transactions/transactionFilters";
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

  it.each([
    ["transactions", { transactionCount: 2 }, "2 transactions to review", transactionsLink({ ...NO_FILTERS, view: TRANSACTION_VIEW.REVIEW })],
    ["documents", { documentCount: 3 }, "3 documents need a look", DOCUMENTS_NEEDING_A_LOOK_LINK],
    ["receipts", { receiptCount: 4 }, "4 rent receipts waiting to send", RECEIPTS_LINK],
    ["payments", { paymentCount: 5 }, "5 payments to match to a tenant", PAYMENT_REVIEW_LINK],
    ["duplicates", { duplicateCount: 6 }, "6 possible duplicates", DUPLICATES_LINK],
    ["Gmail reauth", { needsReauth: true }, "Gmail needs you to sign in again", INTEGRATIONS_LINK],
  ] as const)("shows a %s row that opens its list", async (_name, overrides, label, path) => {
    await render(<WaitingBody {...props(overrides)} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: label }));
    expect(mockNavigate).toHaveBeenCalledWith(path);
  });

  it("shows every row together", async () => {
    await render(
      <WaitingBody
        {...props({ transactionCount: 2, documentCount: 3, receiptCount: 4, paymentCount: 5, duplicateCount: 6, needsReauth: true })}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(6);
  });

  it("shows the skeleton rather than a failure while loading", async () => {
    await render(<WaitingBody {...props({ isLoading: true, failedMessage: "I couldn't check your transactions." })} />);
    expect(screen.getByLabelText("Loading what's waiting for you")).toBeTruthy();
    expect(screen.queryByText("I couldn't check your transactions.")).toBeNull();
  });

  it("shows caught up rather than rows", async () => {
    await render(<WaitingBody {...props({ isCaughtUp: true, duplicateCount: 6, failedMessage: "I couldn't check your documents." })} />);
    expect(screen.getByText("You're all caught up.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("I couldn't check your documents.")).toBeNull();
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
