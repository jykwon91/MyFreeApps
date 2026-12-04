import type { ItemPageResult } from "./itemPageResult";

/** An item page while its shards load. */
export type ItemPageState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; result: ItemPageResult };
