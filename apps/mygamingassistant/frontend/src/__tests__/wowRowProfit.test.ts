import { describe, expect, it } from "vitest";
import { rowProfit } from "@mygamingassistant/api-client/wow/lib/professions/rowProfit";
import type { RowSale } from "@mygamingassistant/api-client/wow/types/auctionHouse/rowSale";
import type { ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";

const entry = { crafts: 2.2, recipe: { creates: { id: 1, name: "Linen Belt", count: 2 } } } as unknown as Pick<ResolvedCraftStep, "recipe" | "crafts">;
const sale = (materials: number, sells: number, onSale = 40): RowSale => ({ materials, sells, gap: null, onSale });

describe("rowProfit", () => {
  it("makes whole crafts' worth of items: a part craft rounds up", () => {
    expect(rowProfit(entry, sale(100, 100)).made).toBe(6);
  });

  it("is a profit, with the amount, when the products sell for more than the materials cost", () => {
    const row = rowProfit(entry, sale(5_000, 12_500));
    expect(row.isProfit).toBe(true);
    expect(row.netText).toBe("+75s profit");
    expect(row.materialsText).toBe("~50s");
    expect(row.sellsText).toBe("~1g 25s");
  });

  it("is a cost, with the amount, when the materials cost more than the products sell for", () => {
    const row = rowProfit(entry, sale(12_500, 5_000));
    expect(row.isProfit).toBe(false);
    expect(row.netText).toBe("~75s cost");
  });

  it("says nothing sells, and counts a gap, when no price is trusted", () => {
    const row = rowProfit(entry, { materials: 5_000, sells: 0, gap: "none", onSale: 0 });
    expect(row.sellsText).toBe("nothing");
    expect(row.isProfit).toBe(false);
    expect(row.note).toContain("No auction price");
  });
});
