/** Standings close to unlocking something the character would use. Pure. */
import { REPUTATION_CLOSE_SHARE } from "../../data/advisor/advisorConfig";
import { findClass } from "../../data/classes";
import { allProfessions, knownSpells } from "./characterFacts";
import { planItemIds } from "./wornGear";
import { FACTION } from "../../types/worldMap";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { ReputationReward } from "../../types/reputation/reputationReward";

function useful(input: AdvisorInput, reward: ReputationReward, picks: ReadonlySet<number>, known: ReadonlySet<number>): boolean {
  const cls = findClass(input.settings.classId)?.id;
  if (reward.classes && cls && !reward.classes.includes(cls)) return false;
  if (picks.has(reward.id)) return true;
  if (reward.skillLine === null || !reward.teaches) return false;
  const profession = allProfessions(input.character).find((p) => p.id === reward.skillLine);
  return profession !== undefined && !known.has(reward.teaches.spellId);
}

export function reputationFlags(input: AdvisorInput): CheckResult {
  const { character, reputation, settings } = input;
  if (!character.reputations) return { flags: [], unknowns: [{ id: "reputation", title: "Reputation unlocks", reason: "Blizzard didn't send your reputations." }] };
  const picks = planItemIds(input);
  const known = knownSpells(input);
  const other = settings.faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const flags: AdviceFlag[] = [];
  for (const standing of character.reputations) {
    const left = standing.max - standing.value;
    if (standing.max <= 0 || left > standing.max * REPUTATION_CLOSE_SHARE) continue;
    const rewards = reputation.rewards.filter(
      (r) => r.factionId === standing.id && r.rankIndex === standing.tier + 1 && r.side !== other && useful(input, r, picks, known),
    );
    if (rewards.length === 0) continue;
    flags.push({
      id: `reputation:${standing.id}`,
      kind: "reputation",
      group: "progress",
      title: `${left.toLocaleString("en-US")} more ${standing.name} reputation`,
      why: `${rewards[0].rank} unlocks ${rewards.length === 1 ? rewards[0].name : `${rewards.length} things you'd use`}.`,
      evidence: [`${standing.standing}, ${standing.value} of ${standing.max}.`, ...rewards.slice(0, 5).map((r) => r.name)],
      how: ["See how to earn it on the Reputation page."],
      links: [{ label: "Reputation rewards", to: "/wow-forever/reputation" }],
      sources: ["character"],
      value: null,
    });
  }
  return { flags, unknowns: [] };
}
