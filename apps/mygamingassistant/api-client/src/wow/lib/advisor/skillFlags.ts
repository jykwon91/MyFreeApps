/** Skills at their rank's cap, far behind, or not learned. Pure. */
import { SECONDARY_SKILLS, SKILL_CAP, SKILL_CAP_MARGIN, SKILL_LOW } from "../../data/advisor/advisorConfig";
import { levelCap } from "../../data/levelCap";
import { professionOfLine, trainerLines } from "./trainerLines";
import { allProfessions } from "./characterFacts";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";

function skillFlag(input: AdvisorInput, id: number, title: string, why: string, action: string): AdviceFlag {
  const profession = professionOfLine(id);
  return {
    id: `skill:${id}`,
    kind: "skill",
    group: "progress",
    icon: { kind: "profession", profession: profession ?? "firstaid" },
    title,
    why,
    steps: profession ? trainerLines(input, profession, action) : [{ text: action }],
    unconfirmed: ["Where trainers stand is Classic data. It hasn't been checked against Forever."],
    evidence: [],
    links: [{ label: "Profession guides", to: "/wow-forever/professions" }],
    sources: ["character"],
    value: null,
  };
}

export function skillFlags(input: AdvisorInput): CheckResult {
  const { character, now } = input;
  if (!character.professions) {
    return { flags: [], unknowns: [{ id: "skills", title: "Profession skills", reason: "Blizzard didn't send your professions." }] };
  }
  const flags: AdviceFlag[] = [];
  const capped = character.level >= levelCap(now);
  for (const { id, name, skill, max_skill } of allProfessions(character)) {
    const low = capped && skill < (id in SECONDARY_SKILLS ? SKILL_LOW.secondary : SKILL_LOW.primary);
    if (max_skill < SKILL_CAP && max_skill - skill <= SKILL_CAP_MARGIN) {
      flags.push(skillFlag(input, id, `Train the next ${name} rank`, `You're at ${skill} of ${max_skill}: skill-ups stop at ${max_skill}.`, "Train at"));
    } else if (low) {
      flags.push(skillFlag(input, id, `Level up ${name}`, `${skill} of ${SKILL_CAP} at level ${character.level}. Follow the ${name} guide below.`, "Ranks are trained by"));
    }
  }
  const have = new Set(character.professions.secondaries.map((p) => p.id));
  for (const [id, name] of Object.entries(SECONDARY_SKILLS)) {
    if (!have.has(Number(id))) flags.push(skillFlag(input, Number(id), `Learn ${name}`, "It's a free extra skill: it doesn't use a profession slot.", "Learn it from"));
  }
  return { flags, unknowns: [] };
}
