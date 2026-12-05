import { downrankFormulaPoints } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormulaPoints";
import type { DownrankFormulaPoint } from "@mygamingassistant/api-client/wow/types/downrank/downrankFormulaPoint";
import type { DownrankKind } from "@mygamingassistant/api-client/wow/types/downrank/downrankKind";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { DOWNRANK_MESSAGES } from "../constants/wowDownrank";

/** How a rank is worked out, as the phone's sheet says it: the shared rules, naming where the penalty's switch is. */
export function phoneDownrankFormulaPoints(kind: DownrankKind): DownrankFormulaPoint[] {
  return downrankFormulaPoints(kind).map((point) => ({
    ...point,
    tags: point.tags.map((tag) => (tag.provenance === PROVENANCE.unconfirmed ? { ...tag, detail: DOWNRANK_MESSAGES.lowLevelInSheet } : tag)),
  }));
}
