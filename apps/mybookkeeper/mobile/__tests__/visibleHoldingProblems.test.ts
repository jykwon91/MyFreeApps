import { visibleHoldingProblems } from "../src/features/investments/visibleHoldingProblems";

const PROBLEMS = { financialAccountId: "account_required", ticker: "ticker_or_name", quantity: "required", price: "required", costBasis: "not_a_number" } as const;

describe("visibleHoldingProblems", () => {
  it("says nothing about a form nothing has been typed in", () => {
    expect(visibleHoldingProblems(PROBLEMS, new Set())).toEqual({});
  });

  it("says a field's problem once it has been typed in, even if it was cleared again", () => {
    expect(visibleHoldingProblems(PROBLEMS, new Set(["quantity"]))).toMatchObject({ quantity: "required" });
    expect(visibleHoldingProblems(PROBLEMS, new Set(["price", "costBasis"]))).toMatchObject({ price: "required", costBasis: "not_a_number" });
    expect(visibleHoldingProblems(PROBLEMS, new Set(["price"]))).not.toHaveProperty("quantity");
  });

  it("says a ticker or a name is needed at the ticker once either has been typed in", () => {
    expect(visibleHoldingProblems(PROBLEMS, new Set(["name"]))).toMatchObject({ ticker: "ticker_or_name" });
    expect(visibleHoldingProblems(PROBLEMS, new Set(["ticker"]))).toMatchObject({ ticker: "ticker_or_name" });
    expect(visibleHoldingProblems(PROBLEMS, new Set(["price"]))).not.toHaveProperty("ticker");
  });

  it("says a missing account once anything has been typed, since Save is off and the choices alone don't say why", () => {
    expect(visibleHoldingProblems(PROBLEMS, new Set(["price"]))).toMatchObject({ financialAccountId: "account_required" });
    expect(visibleHoldingProblems(PROBLEMS, new Set())).not.toHaveProperty("financialAccountId");
  });
});
