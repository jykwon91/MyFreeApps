import { decodeRares } from "./decodeRares";
import type { RareDataFiles } from "../../types/rares/rareDataFiles";
import type { RaresData } from "../../types/rares/raresData";

let cached: Promise<RaresData> | null = null;

/** The rares finder's data, loaded once in its own chunks for the list page and the map layer (a failed load is tried again next time). */
export function loadRares(): Promise<RaresData> {
  if (!cached) {
    cached = Promise.all([
      import("../../data/rares/rares.json"),
      import("../../data/rares/classic/rareSpawns.json"),
    ]).then(([forever, classic]) =>
      decodeRares({ forever: forever.default, classic: classic.default } as unknown as RareDataFiles),
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
