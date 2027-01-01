import { describe, it, expect } from "vitest";
import { ruleFilingFacts } from "@/shared/utils/rule-filing-facts";
import type { ClassificationRule } from "@mybookkeeper/api-client/types/classification-rule/classification-rule";

describe("ruleFilingFacts", () => {
  const rule = {
    transaction_scope: null,
    property_id: null,
    split_property_ids: [],
  } as unknown as ClassificationRule;
  const names = new Map([["p-100", "100 Example"], ["p-102", "102 Example"]]);

  it("says nothing for a rule that only sets a category", () => {
    expect(ruleFilingFacts(rule, names)).toEqual([]);
  });

  it("names the scope and the property", () => {
    expect(ruleFilingFacts({ ...rule, transaction_scope: "rental", property_id: "p-102" }, names)).toEqual(["Rental", "102 Example"]);
  });

  it("names every property of a split, an unknown one as such", () => {
    expect(ruleFilingFacts({ ...rule, split_property_ids: ["p-100", "gone"] }, names)).toEqual([
      "Split evenly: 100 Example, Unknown property",
    ]);
  });
});
