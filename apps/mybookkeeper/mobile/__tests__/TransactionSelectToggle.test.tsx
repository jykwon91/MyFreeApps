import { fireEvent, render, screen } from "@testing-library/react-native";
import TransactionSelectToggle from "../src/features/transactions/TransactionSelectToggle";
import type { TransactionSelectToggleProps } from "../src/types/TransactionSelectToggleProps";

const onSelectAll = jest.fn();
const onStart = jest.fn();
const props = (overrides: Partial<TransactionSelectToggleProps>): TransactionSelectToggleProps => ({
  isSelecting: false,
  isAllSelected: false,
  isSelectingAll: false,
  onSelectAll,
  onStart,
  ...overrides,
});

beforeEach(() => jest.clearAllMocks());

describe("TransactionSelectToggle", () => {
  it("starts selecting when not selecting", async () => {
    await render(<TransactionSelectToggle {...props({})} />);
    expect(screen.getByRole("button", { name: "Select several transactions" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Select every transaction that matches" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Select several transactions" }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("selects every match while selecting", async () => {
    await render(<TransactionSelectToggle {...props({ isSelecting: true })} />);
    const button = screen.getByRole("button", { name: "Select every transaction that matches" });
    expect(button).toBeEnabled();
    await fireEvent.press(button);
    expect(onSelectAll).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("is disabled once everything is selected", async () => {
    await render(<TransactionSelectToggle {...props({ isSelecting: true, isAllSelected: true })} />);
    const button = screen.getByRole("button", { name: "Select every transaction that matches" });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onSelectAll).not.toHaveBeenCalled();
  });

  it("shows it is working while selecting every match", async () => {
    await render(<TransactionSelectToggle {...props({ isSelecting: true, isSelectingAll: true })} />);
    expect(screen.getByText("Selecting…")).toBeTruthy();
  });
});
