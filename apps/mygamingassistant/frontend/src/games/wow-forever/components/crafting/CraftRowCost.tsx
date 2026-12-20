import { rowCostText } from "@mygamingassistant/api-client/wow/crafting/rowCostText";
import type { ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";

/** "~2g 40s" for the row, or which material has no auction price. Nothing before prices are in. */
export default function CraftRowCost({ entry }: { entry: Pick<ResolvedCraftStep, "source" | "cost" | "missing"> }) {
  const cost = rowCostText(entry);
  if (!cost) return null;
  if (cost.kind === "cost") {
    return (
      <p className="text-sm text-right font-medium tabular-nums">
        <span className="sr-only">Expected cost: </span>
        {cost.text}
      </p>
    );
  }
  return <p className="text-xs text-right text-muted-foreground">{cost.text}</p>;
}
