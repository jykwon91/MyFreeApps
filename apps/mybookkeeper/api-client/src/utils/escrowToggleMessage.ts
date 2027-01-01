function counted(count: number, noun: string): string {
  return `${count} ${noun}${count > 1 ? "s" : ""}`;
}

/**
 * What marking a document reference-only did: it removes the transactions that came from it, except
 * the ones tied to a bank transaction. An older server sends no kept count.
 */
export function referenceOnlyMarkedMessage(transactionsRemoved: number, transactionsKept = 0): string {
  const done: string[] = [];
  if (transactionsRemoved > 0) done.push(`removed ${counted(transactionsRemoved, "transaction")}`);
  if (transactionsKept > 0) done.push(`kept ${counted(transactionsKept, "bank transaction")}`);
  if (done.length === 0) return "Marked as reference-only";
  return `Marked as reference-only — ${done.join(", ")}`;
}
