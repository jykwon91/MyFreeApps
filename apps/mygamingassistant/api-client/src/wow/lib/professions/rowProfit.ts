import { formatCost, formatNet } from "../../crafting/matPrices";
import { CRAFT_PROFIT_COPY } from "../../data/professions/crafting/craftRouteModeOptions";
import type { RowSale } from "../../types/auctionHouse/rowSale";
import type { ResolvedCraftStep } from "../../types/crafting";
import { rowSaleNote } from "./rowSaleNote";

export interface RowProfit {
  /** How many the row makes (0 when it makes nothing to sell). */
  made: number;
  materialsText: string;
  /** "nothing" when nothing is expected to sell. */
  sellsText: string;
  netText: string;
  /** The net is a profit (it rounds to more than zero), not a cost. */
  isProfit: boolean;
  note: string | null;
}

/** A Most profit row's money, worked out once for the website and the phone: the materials, what the made items sell for, and the net. */
export function rowProfit(entry: Pick<ResolvedCraftStep, "recipe" | "crafts">, sale: RowSale): RowProfit {
  const { recipe, crafts } = entry;
  // Positive is a cost: a profit is a net below zero.
  const net = sale.materials - sale.sells;
  const made = recipe.creates ? Math.ceil(crafts) * recipe.creates.count : 0;
  return {
    made,
    materialsText: formatCost(sale.materials),
    sellsText: sale.sells > 0 ? formatCost(sale.sells) : CRAFT_PROFIT_COPY.nothing,
    netText: formatNet(net),
    isProfit: Math.round(net) < 0,
    note: rowSaleNote(sale, made),
  };
}
