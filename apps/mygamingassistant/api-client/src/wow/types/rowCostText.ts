/** What a route row says about its cost: a price, or why there is none. */
export interface RowCostText {
  kind: "cost" | "unknown";
  text: string;
}
