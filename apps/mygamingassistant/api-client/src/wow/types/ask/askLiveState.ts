import type { ASK_LIVE } from "../../data/ask/askLiveStates";

export type AskLiveState = (typeof ASK_LIVE)[keyof typeof ASK_LIVE];
