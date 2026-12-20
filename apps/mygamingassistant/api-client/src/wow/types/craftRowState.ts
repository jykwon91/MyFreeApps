export const ROW_STATE = { done: "done", current: "current", ahead: "ahead" } as const;
/** Done = below your skill (muted, still readable); current = where you are; ahead = still to come. */
export type RowState = (typeof ROW_STATE)[keyof typeof ROW_STATE];
