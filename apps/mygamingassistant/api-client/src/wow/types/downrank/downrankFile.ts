import type { DownrankFamily } from "./downrankFamily";

/** `data/downrank/spells.json`: every family with its Forever ranks. */
export interface DownrankFile {
  source: string;
  clientBuild: string;
  families: readonly DownrankFamily[];
}
