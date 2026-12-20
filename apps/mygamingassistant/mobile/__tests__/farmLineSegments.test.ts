import type { FarmLine } from "@mygamingassistant/api-client/wow/types/gold/farmLine";
import { farmLineSegments } from "../src/utils/farmLineSegments";

const ITEM = { kind: "item", item: { id: 2319, name: "Medium Leather" } } as const;

describe("a farm line cut at its item", () => {
  it("gives the words before, the item, and the words after without the mark that tied them to the item", () => {
    const line: FarmLine = { id: "skinnable", parts: [{ kind: "text", text: "Skinnable: " }, ITEM, { kind: "text", text: ", another 90s an hour at a vendor" }, { kind: "auction", copper: 100 }] };
    expect(farmLineSegments(line)).toEqual({
      before: [{ kind: "text", text: "Skinnable: " }],
      item: ITEM,
      after: [{ kind: "text", text: "another 90s an hour at a vendor" }, { kind: "auction", copper: 100 }],
    });
  });

  it("leaves a line with no item whole", () => {
    const line: FarmLine = { id: "greens", parts: [{ kind: "text", text: "Green or better item: about 1 every 50 kills" }] };
    expect(farmLineSegments(line)).toEqual({ before: line.parts, item: null, after: [] });
  });

  it("keeps words that open after the item as they are when no mark joins them", () => {
    const line: FarmLine = { id: "skin", parts: [ITEM, { kind: "text", text: " you skin: about 60 an hour" }] };
    expect(farmLineSegments(line).after).toEqual([{ kind: "text", text: " you skin: about 60 an hour" }]);
  });
});
