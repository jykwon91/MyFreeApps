import { describe, it, expect } from "vitest";
import { ruleFilingFacts } from "@/shared/utils/rule-filing-facts";
import type { ClassificationRule } from "@mybookkeeper/api-client/types/classification-rule/classification-rule";

describe("ruleFilingFacts", () => {
  const rule = {
    transaction_scope: null,
    property_id: null,
    split_property_ids: [],
  } as unknown as ClassificationRule;
  const names = new Map([["p-6732", "6732 Peerless"], ["p-6734", "6734 Peerless"]]);

  it("says nothing for a rule that only sets a category", () => {
    expect(ruleFilingFacts(rule, names)).toEqual([]);
  });

  it("names the scope and the property", () => {
    expect(ruleFilingFacts({ ...rule, transaction_scope: "rental", property_id: "p-6734" }, names)).toEqual(["Rental", "6734 Peerless"]);
  });

  it("names every property of a split, an unknown one as such", () => {
    expect(ruleFilingFacts({ ...rule, split_property_ids: ["p-6732", "gone"] }, names)).toEqual([
      "Split evenly: 6732 Peerless, Unknown property",
    ]);
  });
});
