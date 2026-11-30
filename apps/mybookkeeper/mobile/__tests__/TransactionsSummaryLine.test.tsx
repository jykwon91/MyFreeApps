import { fireEvent, render, screen } from "@testing-library/react-native";
import TransactionsSummaryLine from "../src/features/transactions/TransactionsSummaryLine";

const onClear = jest.fn();

beforeEach(() => jest.clearAllMocks());

describe("TransactionsSummaryLine", () => {
  it("shows the count and the filters, with a way to clear them", async () => {
    await render(<TransactionsSummaryLine onClear={onClear} summary="Rental · Last month" total={12} />);
    expect(screen.getByText(/12 .*Rental · Last month/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("shows only the count, with nothing to clear, when no filter is on", async () => {
    await render(<TransactionsSummaryLine onClear={onClear} summary="" total={3} />);
    expect(screen.getByText(/3 /)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  it("shows only the filters before the count is known", async () => {
    await render(<TransactionsSummaryLine onClear={onClear} summary="Rental" total={undefined} />);
    expect(screen.getByText("Rental")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
  });
});
