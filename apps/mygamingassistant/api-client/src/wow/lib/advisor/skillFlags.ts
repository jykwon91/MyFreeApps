/** Skills at their rank's cap, far behind, or not learned. Pure. */
import { SECONDARY_SKILLS, SKILL_CAP, SKILL_CAP_MARGIN, SKILL_LOW } from "../../data/advisor/advisorConfig";
import { levelCap } from "../../data/levelCap";
import { allProfessions } from "./characterFacts";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";

function skillFlag(id: number, title: string, why: string, how: string): AdviceFlag {
  return {
    id: `skill:${id}`,
    kind: "skill",
    group: "progress",
    title,
    why,
    evidence: [],
    how: [how],
    links: [{ label: "Profession guides", to: "/wow-forever/professions" }],
    sources: ["character"],
    value: null,
  };
}

export function skillFlags({ character, now }: AdvisorInput): CheckResult {
  if (!character.professions) {
    return { flags: [], unknowns: [{ id: "skills", title: "Profession skills", reason: "Blizzard didn't send your professions." }] };
  }
  const flags: AdviceFlag[] = [];
  const capped = character.level >= levelCap(now);
  for (const { id, name, skill, max_skill } of allProfessions(character)) {
    const low = capped && skill < (id in SECONDARY_SKILLS ? SKILL_LOW.secondary : SKILL_LOW.primary);
    if (max_skill < SKILL_CAP && max_skill - skill <= SKILL_CAP_MARGIN) {
      flags.push(skillFlag(id, `Train the next ${name} rank`, `You're at ${skill} of ${max_skill}: skill-ups stop at ${max_skill}.`, `See a ${name} trainer, then keep leveling it.`));
    } else if (low) {
      flags.push(skillFlag(id, `Level up ${name}`, `${skill} of ${SKILL_CAP} at level ${character.level}.`, `Follow the ${name} guide.`));
    }
  }
  const have = new Set(character.professions.secondaries.map((p) => p.id));
  for (const [id, name] of Object.entries(SECONDARY_SKILLS)) {
    if (!have.has(Number(id))) flags.push(skillFlag(Number(id), `Learn ${name}`, "It's a free extra skill: it doesn't use a profession slot.", `See a ${name} trainer.`));
  }
  return { flags, unknowns: [] };
}
