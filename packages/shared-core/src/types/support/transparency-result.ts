import type { TransparencyData } from "./transparency-data";

export type TransparencyResult =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; data: TransparencyData };
