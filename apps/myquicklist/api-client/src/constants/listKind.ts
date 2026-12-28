import type { ListKind } from "../types/quick-list/list-kind";

export const LIST_KIND = {
  PLAIN: "plain",
  CHECKLIST: "checklist",
  CONSUME: "consume",
} as const satisfies Record<string, ListKind>;
