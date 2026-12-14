import { LEVELING_SPEC_ID } from "../../data/classes";
import type { StatWeights } from "../../data/weights/statWeights";
import { characterClassId } from "../character/characterClassId";
import { resolveHelpSpecId } from "./guildHelpSpec";
import { pvpWeights } from "./pvpWeights";
import { resolveWeights } from "../../scoring/resolveWeights";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";

/**
 * The stat weights Help each other scores a member's gear with: their spec's Level 60 weights when their
 * talents name one, else their class's leveling weights; for PvP, with Stamina raised (`pvpWeights`).
 * Null for an unknown class.
 */
export function guildHelpWeights(member: GuildHelpMember, mode: GuildHelpMode = "pve"): StatWeights | null {
  const classId = member.class_name ? characterClassId(member.class_name) : undefined;
  if (!classId) return null;
  const specId = resolveHelpSpecId(member.talents);
  const { weights } = resolveWeights({
    classId,
    specId: specId ?? LEVELING_SPEC_ID,
    bracket: specId !== null ? "level60" : "leveling",
    currentHitPct: null,
  }, mode);
  return mode === "pvp" ? pvpWeights(weights) : weights;
}
