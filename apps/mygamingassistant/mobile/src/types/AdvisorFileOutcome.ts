/**
 * How picking the Advisor's files ended. A problem is a message the screen shows; a cancel is silent. A pick of two files can keep one and
 * name the other: `skipped` says which and why.
 */
export type AdvisorFileOutcome = { kind: "saved"; skipped?: string } | { kind: "cancelled" } | { kind: "problem"; message: string };
