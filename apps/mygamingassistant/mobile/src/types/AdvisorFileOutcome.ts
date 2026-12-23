/** How picking the Advisor's files ended. A problem is a message the screen shows; a cancel is silent. */
export type AdvisorFileOutcome = { kind: "saved" } | { kind: "cancelled" } | { kind: "problem"; message: string };
