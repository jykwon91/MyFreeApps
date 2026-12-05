import type { DownrankKind } from "./downrankKind";

/** The +healing and +spell damage remembered on this device; a kind never typed is absent. */
export type SavedDownrankBonus = Partial<Record<DownrankKind, number>>;
