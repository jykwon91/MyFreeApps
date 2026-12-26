import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../src/constants/budget";
import BudgetMonthNav from "../src/features/budget/BudgetMonthNav";
import { thisMonth } from "../src/features/budget/thisMonth";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe("the budget month nav", () => {
  it("names the month and the two it goes to, across a year boundary both ways", async () => {
    const onChange = jest.fn();
    await render(<BudgetMonthNav currentMonth="2026-06" month="2026-12" onChange={onChange} />);
    expect(screen.getByTestId("budget-month-title")).toHaveTextContent("December 2026");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.nextMonth("January 2027") }));
    expect(onChange).toHaveBeenLastCalledWith("2027-01");
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.previousMonth("November 2026") }));
    expect(onChange).toHaveBeenLastCalledWith("2026-11");
  });

  it("keeps the month's name on one line, shrinking it, so it never breaks inside a word at the largest text size", async () => {
    await render(<BudgetMonthNav currentMonth="2026-06" month="2026-09" onChange={jest.fn()} />);
    expect(screen.getByTestId("budget-month-title")).toHaveProp("adjustsFontSizeToFit", true);
    expect(screen.getByTestId("budget-month-title")).toHaveProp("numberOfLines", 1);
  });

  it("goes back to January from the new year", async () => {
    const onChange = jest.fn();
    await render(<BudgetMonthNav currentMonth="2027-01" month="2027-01" onChange={onChange} />);
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.previousMonth("December 2026") }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12");
  });

  it("offers a way back to this month only from another one, and goes there", async () => {
    const onChange = jest.fn();
    const { rerender } = await render(<BudgetMonthNav currentMonth="2026-06" month="2026-06" onChange={onChange} />);
    expect(screen.queryByRole("button", { name: MSG.thisMonth })).toBeNull();
    await rerender(<BudgetMonthNav currentMonth="2026-06" month="2026-03" onChange={onChange} />);
    await fireEvent.press(screen.getByRole("button", { name: MSG.thisMonth }));
    expect(onChange).toHaveBeenLastCalledWith("2026-06");
  });

  // The screen opens on thisMonth(): the month on the phone's clock, never the one UTC reads, which differs at the edges of a month.
  it.each([
    ["the last evening of a month", new Date(2026, 11, 31, 23, 30), "2026-12"],
    ["the first minutes of a month", new Date(2027, 0, 1, 0, 30), "2027-01"],
  ])("today's month on %s is the phone's local one", (_name, moment, expected) => {
    expect(thisMonth(moment)).toBe(expected);
  });
});
