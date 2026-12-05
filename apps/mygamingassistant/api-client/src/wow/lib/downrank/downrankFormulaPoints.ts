import { DOWNRANK_COPY } from "../../data/downrank/downrankCopy";
import { DOWNRANK_AMOUNT_WORD, DOWNRANK_PROVENANCE_DETAIL } from "../../data/downrank/downrankLabels";
import type { DownrankFormulaPoint } from "../../types/downrank/downrankFormulaPoint";
import type { DownrankKind } from "../../types/downrank/downrankKind";
import { PROVENANCE } from "../../types/provenance/provenance";

const CLASSIC_RULE = { provenance: PROVENANCE.classic, detail: DOWNRANK_PROVENANCE_DETAIL.classicRules };

/** How a rank is worked out, in plain words, for a heal or a damage spell. */
export function downrankFormulaPoints(kind: DownrankKind): DownrankFormulaPoint[] {
  const word = DOWNRANK_AMOUNT_WORD[kind];
  return [
    { key: "share", text: DOWNRANK_COPY.formulaShare(word), tags: [{ provenance: PROVENANCE.client, detail: DOWNRANK_PROVENANCE_DETAIL.gameFiles }] },
    {
      key: "lowLevel",
      text: DOWNRANK_COPY.formulaLowLevel,
      tags: [CLASSIC_RULE, { provenance: PROVENANCE.unconfirmed, detail: DOWNRANK_PROVENANCE_DETAIL.lowLevel }],
    },
    { key: "pastMax", text: DOWNRANK_COPY.formulaPastMax, tags: [CLASSIC_RULE] },
    { key: "perSecond", text: DOWNRANK_COPY.formulaPerSecond(word), tags: [] },
  ];
}
