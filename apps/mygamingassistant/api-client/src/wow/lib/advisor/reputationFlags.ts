/** Standings close to unlocking something the character would use. Pure. */
import { EARN_NAMED, REPUTATION_CLOSE_SHARE } from "../../data/advisor/advisorConfig";
import { findClass } from "../../data/classes";
import { allProfessions, knownSpells } from "./characterFacts";
import { upgradePlanIds } from "./wornGear";
import { FACTION, type Faction } from "../../types/worldMap";
import type { AdviceLine } from "../../types/advisor/adviceLine";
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
  const picks = upgradePlanIds(input);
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
    const [top] = rewards;
    const earn = reputation.earn.get(standing.id);
    const mine = (side: Faction) => side !== other;
    const quests = (earn?.quests.filter((q) => mine(q.side)) ?? []).slice(0, EARN_NAMED);
    const kills = (earn?.kills.filter((k) => mine(k.side)) ?? []).slice(0, EARN_NAMED);
    const earnSteps: AdviceLine[] = [
      ...quests.map((q) => ({ text: `+${q.value} each`, refs: [{ kind: "quest" as const, id: q.id, name: q.title, icon: null }] })),
      ...kills.map((k) => ({ text: `Kill ${k.name}: +${k.value}, up to ${k.maxRank}`, spot: { ...k.spot, subzone: "" } })),
      ...(earn?.instances.slice(0, EARN_NAMED) ?? []).map((i) => ({ text: `Kill creatures in ${i.name}: up to +${i.value}, to ${i.maxRank}` })),
    ];
    flags.push({
      id: `reputation:${standing.id}`,
      kind: "reputation",
      group: "progress",
      icon: { kind: "item", itemId: top.id },
      gets: { label: "It unlocks", itemId: top.id, name: top.name, item: input.items.get(top.id) },
      steps: earnSteps.length > 0 ? earnSteps : [{ text: "How to earn it isn't in our data." }],
      unconfirmed: ["How standing is earned is Classic data. It hasn't been checked against Forever."],
      ...(rewards.length > 1
        ? { more: { title: "Everything it unlocks", lines: [{ text: "", refs: rewards.map((r) => ({ kind: "item" as const, id: r.id, name: r.name })) }] } }
        : {}),
      title: `${left.toLocaleString("en-US")} more ${standing.name} reputation`,
      why: `${top.rank} unlocks ${rewards.length === 1 ? rewards[0].name : `${rewards.length} things you'd use`}.`,
      evidence: [`${standing.standing}, ${standing.value} of ${standing.max}.`],
      links: [{ label: "Reputation rewards", to: "/wow-forever/reputation" }],
      sources: ["character"],
      value: null,
    });
  }
  return { flags, unknowns: [] };
}
