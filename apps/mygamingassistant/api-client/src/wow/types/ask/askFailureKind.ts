import type { ASK_FAILURE } from "../../data/ask/askFailureKinds";

export type AskFailureKind = (typeof ASK_FAILURE)[keyof typeof ASK_FAILURE];
