import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../src/constants/budget";
import { budgetLineHint } from "../src/features/budget/budgetLineHint";
import { aBudgetMonth } from "../test-support/budgetServer";

const [UNDER, OVER, NONE, ARCHIVED] = aBudgetMonth().lines;

describe("the line under a category's spent amount", () => {
  it("states the budget, what is left and what was refunded, printed and in words", () => {
    expect(budgetLineHint(UNDER, "USD")).toEqual({
      shown: `${MESSAGES.ofBudget("$400.00")} · ${MSG.remaining("$180.50")} · ${MSG.refunded("$30.50")}`,
      spoken: `${MESSAGES.ofBudget("400 dollars")} · ${MSG.remaining("180 dollars and 50 cents")} · ${MSG.refunded("30 dollars and 50 cents")}`,
    });
  });

  it("states by how much a category is over budget", () => {
    expect(budgetLineHint(OVER, "USD")).toEqual({
      shown: `${MESSAGES.ofBudget("$100.00")} · ${MSG.over("$20.00")}`,
      spoken: `${MESSAGES.ofBudget("100 dollars")} · ${MSG.over("20 dollars")}`,
    });
  });

  it("says there is no budget, and leaves out the refund when there was none", () => {
    expect(budgetLineHint(NONE, "USD")).toEqual({ shown: MSG.noBudget, spoken: MSG.noBudget });
  });

  it("says an archived category is archived first", () => {
    expect(budgetLineHint(ARCHIVED, "USD").shown).toBe(`${MSG.archived} · ${MSG.noBudget}`);
  });
});
