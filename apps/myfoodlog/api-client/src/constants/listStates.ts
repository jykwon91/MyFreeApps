import type { ListState } from "../types/place/list-state";

export const LIST_STATE = {
  GO_BACK: "go_back",
  SKIP: "skip",
} as const satisfies Record<string, ListState>;

export const LIST_STATE_LABEL: Readonly<Record<ListState, string>> = {
  go_back: "Go back",
  skip: "Skip",
};
