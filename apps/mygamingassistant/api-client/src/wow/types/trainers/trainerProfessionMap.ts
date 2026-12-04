import type { TrainerRecipeTuple } from "./trainerRecipeTuple";

/** NPC entry id (string) → sorted recipe tuples. */
export type TrainerProfessionMap = Record<string, readonly TrainerRecipeTuple[]>;
