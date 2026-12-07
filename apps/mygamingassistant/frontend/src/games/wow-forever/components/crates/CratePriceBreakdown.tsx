import { crateBreakdownParts } from "@mygamingassistant/api-client/wow/lib/crates/crateBreakdownParts";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";

/** A phone card's "Crate X + Bundle Y − Refund Z" line; the wide grid has a column for each. */
export default function CratePriceBreakdown({ row }: { row: CrateRow }) {
  const { crate, bundle, refund } = crateBreakdownParts(row);
  return (
    <p className="text-xs text-muted-foreground">
      Crate {crate} + Bundle {bundle} − Refund {refund}
    </p>
  );
}
