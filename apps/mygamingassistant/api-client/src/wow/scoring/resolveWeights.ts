import { findSpec, LEVELING_SPEC_ID } from "../data/classes";
import { LEVELING_WEIGHTS } from "../data/weights/levelingWeights";
import { PAWN_CLASSIC_WEIGHTS } from "../data/weights/pawnClassicWeights";
import type { StatWeights } from "../data/weights/statWeights";
import type { CompareSettings } from "../types/compareSettings";
import type { GuildHelpMode } from "../types/guild/guildHelpMode";
import { withoutResistance } from "./withoutResistance";

export type WeightSource = "pawn-classic" | "leveling-heuristic";

export interface ResolvedWeights {
  weights: StatWeights;
  source: WeightSource;
  notes: string[];
}

/**
 * Pick the weight table for the chosen class/spec/bracket.
 *
 * - Leveling bracket, or spec "Leveling (any)": the class leveling heuristic.
 * - Level 60 + a real spec: Pawn's Classic scale for that spec.
 * - Resistance is only scored when `mode` is PvP: in PvE it matters in specific fights only.
 */
export function resolveWeights(settings: CompareSettings, mode: GuildHelpMode = "pve"): ResolvedWeights {
  const { classId, specId, bracket } = settings;
  const spec = findSpec(classId, specId);
  const pawn = PAWN_CLASSIC_WEIGHTS[`${classId}/${specId}`];

  if (bracket === "level60" && spec && pawn) {
    const weights = mode === "pvp" ? pawn : withoutResistance(pawn);
    return { weights, source: "pawn-classic", notes: [] };
  }

  const notes: string[] = [];
  if (bracket === "level60" && specId === LEVELING_SPEC_ID) {
    notes.push("Pick a spec to use Level 60 weights — using leveling weights for now.");
  }
  return { weights: LEVELING_WEIGHTS[classId], source: "leveling-heuristic", notes };
}
