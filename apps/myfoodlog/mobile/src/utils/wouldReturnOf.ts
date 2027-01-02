import type { Reaction } from "@myfoodlog/api-client/types/reaction";

/**
 * How the server's read of a spoken review answers Would you go back?: loved is yes, skip is no. A "fine" is neither,
 * so the question stays unanswered for the owner to choose. Never a guess.
 */
export function wouldReturnOf(reaction: Reaction | null): boolean | null {
  if (reaction === "loved") return true;
  if (reaction === "skip") return false;
  return null;
}
