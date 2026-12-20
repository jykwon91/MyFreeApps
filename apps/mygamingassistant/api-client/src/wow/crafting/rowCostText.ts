import type { ResolvedCraftStep } from "../types/crafting";
import type { RowCostText } from "../types/rowCostText";
import { formatCost } from "./matPrices";

/** Names after this many read as "and 2 more" — the row's materials list has the rest. */
const MISSING_NAMES = 2;

function missingText(missing: readonly { name: string }[]): string {
  const names = missing.slice(0, MISSING_NAMES).map((m) => m.name);
  const extra = missing.length - names.length;
  if (extra > 0) return `${names.join(", ")} and ${extra} more`;
  return names.join(" and ");
}

/** What a route row says about its cost: "~2g 40s", or which material has no auction price. Null before prices are in. */
export function rowCostText(entry: Pick<ResolvedCraftStep, "source" | "cost" | "missing">): RowCostText | null {
  if (!entry.source) return null;
  if (entry.cost !== undefined) return { kind: "cost", text: formatCost(entry.cost) };
  if (!entry.missing?.length) return null;
  return { kind: "unknown", text: `Cost unknown — no auction price for ${missingText(entry.missing)}` };
}
