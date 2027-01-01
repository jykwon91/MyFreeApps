import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { monthOf } from "@mybookkeeper/api-client/utils/monthText";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../src/constants/budget";
import BudgetMonthNav from "../src/features/budget/BudgetMonthNav";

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

  it("puts the month's name on its own line above the arrows, wrapping at large text instead of shrinking", async () => {
    await render(<BudgetMonthNav currentMonth="2026-06" month="2026-09" onChange={jest.fn()} />);
    const title = screen.getByTestId("budget-month-title");
    expect(title).toHaveProp("accessibilityRole", "header");
    expect(title.props.adjustsFontSizeToFit).toBeUndefined();
    expect(title.props.numberOfLines).toBeUndefined();
    const nav = screen.getByTestId("budget-month-nav");
    expect(nav.props.style.flexDirection).toBeUndefined();
    expect(nav.children[0]).toBe(title);
  });

  it("keeps the two arrows on one row that never wraps, and puts This month on its own line below", async () => {
    await render(<BudgetMonthNav currentMonth="2026-06" month="2026-03" onChange={jest.fn()} />);
    const nav = screen.getByTestId("budget-month-nav");
    const arrows = screen.getByTestId("budget-month-arrows");
    expect(StyleSheet.flatten(arrows.props.style)).toMatchObject({ flexDirection: "row", justifyContent: "space-between" });
    expect(StyleSheet.flatten(arrows.props.style).flexWrap).toBeUndefined();
    expect(within(arrows).getAllByRole("button")).toHaveLength(2);
    expect(within(arrows).queryByRole("button", { name: MSG.thisMonth })).toBeNull();
    expect(within(nav).getByRole("button", { name: MSG.thisMonth })).toBeTruthy();
  });

  it.each([
    ["the first month the server answers for", "2020-01", MESSAGES.previousMonth("December 2019")],
    ["the last month the server answers for", "2099-12", MESSAGES.nextMonth("January 2100")],
  ])("stops at %s, so there is no arrow to a month that can only fail to load", async (_name, month, arrow) => {
    const onChange = jest.fn();
    await render(<BudgetMonthNav currentMonth="2026-06" month={month} onChange={onChange} />);
    const button = screen.getByRole("button", { name: arrow });
    expect(button.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps both arrows one month inside the limits", async () => {
    await render(<BudgetMonthNav currentMonth="2026-06" month="2020-02" onChange={jest.fn()} />);
    expect(screen.getByRole("button", { name: MESSAGES.previousMonth("January 2020") }).props.accessibilityState.disabled).toBe(false);
    expect(screen.getByRole("button", { name: MESSAGES.nextMonth("March 2020") }).props.accessibilityState.disabled).toBe(false);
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

  // The screen opens on monthOf(new Date()): the month on the phone's clock, never the one UTC reads, which differs at the edges of a month.
  it.each([
    ["the last evening of a month", new Date(2026, 11, 31, 23, 30), "2026-12"],
    ["the first minutes of a month", new Date(2027, 0, 1, 0, 30), "2027-01"],
  ])("the month of %s is the phone's local one", (_name, moment, expected) => {
    expect(monthOf(moment)).toBe(expected);
  });
});
