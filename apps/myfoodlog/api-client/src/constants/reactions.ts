import type { Reaction } from "../types/reaction";

export const REACTION = {
  LOVED: "loved",
  FINE: "fine",
  SKIP: "skip",
} as const satisfies Record<string, Reaction>;

/** In the order they are offered. */
export const REACTIONS: readonly Reaction[] = [REACTION.LOVED, REACTION.FINE, REACTION.SKIP];

export const REACTION_LABEL: Readonly<Record<Reaction, string>> = {
  loved: "Loved it",
  fine: "It was fine",
  skip: "Skip it",
};
