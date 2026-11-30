import type { WriteResult } from "../types/WriteResult";

/** The `useWrite` outcomes code branches on besides a failure, named so none is compared as a bare string. */
export const WRITE_RESULT = {
  done: "done",
  busy: "busy",
  cancelled: "cancelled",
  gone: "gone",
} as const satisfies Record<string, WriteResult>;
