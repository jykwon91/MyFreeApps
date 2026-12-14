import { GOLD_CONFIDENCE, type GoldConfidence } from "../../data/gold/goldTypes";
import type { PlainProvenance } from "../../types/provenance/plainProvenance";
import { PROVENANCE } from "../../types/provenance/provenance";

const GOLD_PROVENANCE: Readonly<Record<GoldConfidence, PlainProvenance>> = {
  [GOLD_CONFIDENCE.classic]: PROVENANCE.classic,
  [GOLD_CONFIDENCE.forever]: PROVENANCE.published,
  [GOLD_CONFIDENCE.unknown]: PROVENANCE.unconfirmed,
};

/** A Making gold tip's badge: Classic tip → Classic data, published for Forever → Official, unknown → Unconfirmed. */
export function goldProvenance(confidence: GoldConfidence): PlainProvenance {
  return GOLD_PROVENANCE[confidence];
}
