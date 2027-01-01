/** Why the server wouldn't delete a property. */
export interface PropertyDeleteRefusal {
  transactionCount: number;
  /** Nothing but stale figures holds it: recalculating the tax return would drop them. */
  recomputeClears: boolean;
}
