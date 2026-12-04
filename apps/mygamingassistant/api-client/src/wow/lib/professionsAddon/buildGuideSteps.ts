import type { RouteStep, TrainerNpc } from "../../data/professions/professionTypes";
import { baseStep } from "./baseStep";
import { npcPlace } from "./npcPlace";
import { parseSkillSpan } from "./parseSkillSpan";
import type { AddonPlace } from "../../types/professionsAddon/addonPlace";
import type { AddonStep } from "../../types/professionsAddon/addonStep";
import { ADDON_STEP_KIND } from "../../types/professionsAddon/addonStep";
import type { PlayerFaction } from "../../types/worldMap";

type MilestoneNpc = TrainerNpc | Readonly<Record<PlayerFaction, TrainerNpc>>;

function isSingleNpc(npc: MilestoneNpc): npc is TrainerNpc {
  return "npcId" in npc;
}

function milestonePlaces(npc: MilestoneNpc): { A: AddonPlace[]; H: AddonPlace[] } {
  if (isSingleNpc(npc)) return { A: [npcPlace(npc)], H: [npcPlace(npc)] };
  return { A: [npcPlace(npc.A)], H: [npcPlace(npc.H)] };
}

/** A hand-written guide route (Cooking, Fishing and the gathering professions) as addon rows, in the site's order. */
export function buildGuideSteps(route: readonly RouteStep[]): AddonStep[] {
  return route.map((entry): AddonStep => {
    const { from, to } = parseSkillSpan(entry.skill);
    const confirmed = entry.confidence === "confirmed";
    if (entry.kind === "craft") {
      return {
        ...baseStep(ADDON_STEP_KIND.text, from, to, entry.name, confirmed),
        text: entry.materials,
        source: entry.source,
        note: entry.note ?? null,
        mats: (entry.mats ?? []).map((mat) => ({ id: mat.id, name: mat.name, count: null })),
      };
    }
    return {
      ...baseStep(ADDON_STEP_KIND.milestone, from, to, entry.name, confirmed),
      text: entry.detail,
      rank: entry.teaches?.rank ?? null,
      places: entry.npc ? milestonePlaces(entry.npc) : null,
    };
  });
}
