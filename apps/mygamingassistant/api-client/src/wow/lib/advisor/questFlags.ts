/**
 * Quests to finish or pick up: ones rewarding an item better than what's worn (pre-raid items first),
 * and class quests with a big reward. Pure.
 */
import { QUEST_FLAGS_PER_SLOT, RAID_GATED_QUESTS, RAID_QUESTS_LISTED, VALUABLE_QUESTS, VALUABLE_SPELLS } from "../../data/advisor/advisorConfig";
import { PROVENANCE } from "../../types/provenance/provenance";
import { FACTION } from "../../types/worldMap";
import { PRE_BIS_PROOF } from "../../data/preBis/preBisProofTags";
import { laterQuestLine, questStepLines } from "./questStepLines";
import { replacesFor } from "./replacesFor";
import { meetsRequirements } from "./questEligibility";
import { planItemIds, upgradeFrom } from "./wornGear";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdviceLink } from "../../types/advisor/adviceLink";
import type { AdviceIcon } from "../../types/advisor/adviceIcon";
import type { AdviceRef } from "../../types/advisor/adviceRef";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { QuestLead } from "../../types/advisor/questLead";
import type { QuestLeadStep } from "../../types/advisor/questLeadStep";

/** The steps still to do: after the last one turned in (a line can hold variants you never take). */
function remaining(input: AdvisorInput, lead: QuestLead): QuestLeadStep[] {
  const { completed, settings } = input;
  const other = settings.faction === FACTION.alliance ? FACTION.horde : FACTION.alliance;
  const mine = lead.steps.filter((s) => s.side !== other && (s.classes.length === 0 || s.classes.includes(settings.classId)));
  const done = mine.map((s) => completed?.has(s.questId) ?? false);
  return mine.slice(done.lastIndexOf(true) + 1);
}

function sideUnknown(lead: QuestLead): boolean {
  return lead.steps.some((step) => step.sideUnknown);
}

function requirementLines(lead: QuestLead, next: QuestLeadStep): string[] {
  const { api } = lead;
  const lines: string[] = [];
  if (next.minLevel === 0) lines.push("The level it asks for isn't published.");
  if (sideUnknown(lead)) lines.push("Neither Blizzard nor the Classic data names its faction, so check it isn't the other side's.");
  if (api?.type === "Raid") lines.push("Blizzard marks it as a raid quest, so expect to need things from raids.");
  for (const need of api?.reputations ?? []) lines.push(`It asks for a certain standing with ${need.name}.`);
  return lines;
}

function needsRaid(lead: QuestLead, left: readonly QuestLeadStep[]): boolean {
  return lead.api?.type === "Raid" || left.some((step) => RAID_GATED_QUESTS.has(step.title));
}

interface SlotFlag {
  slot: string;
  /** Already in the log: shown whatever else the slot has. */
  active: boolean;
  /** Blizzard marks the quest as a raid one. */
  raid: boolean;
  /** No data says whose quest it is. */
  sideUnknown: boolean;
  itemId: number;
  /** "4 better than what's in your neck slot". */
  line: string;
  quest: AdviceRef;
  reward: AdviceRef;
  flag: AdviceFlag;
}

function leadFlag(input: AdvisorInput, lead: QuestLead, inLog: ReadonlySet<number>, planIds: ReadonlySet<number>): SlotFlag | null {
  const final = lead.steps[lead.steps.length - 1];
  const item = input.items.get(lead.itemId);
  if (!final || !item || input.completed?.has(final.questId)) return null;
  const upgrade = upgradeFrom(input, item, planIds);
  if (!upgrade) return null;
  const left = remaining(input, lead);
  if (left[left.length - 1]?.questId !== final.questId) return null;
  const next = left.find((s) => inLog.has(s.questId)) ?? left[0];
  if (!next) return null;
  const active = inLog.has(next.questId);
  // Without the turned-in list there's no saying what's still open, only what's in the log.
  if (!active && (!input.completed || next.minLevel > input.character.level)) return null;
  if (!active && lead.api && !meetsRequirements(input, lead.api)) return null;
  const { slotLabel, gain, preBis, over } = upgrade;
  const slot = slotLabel.toLowerCase();
  const worth = `${gain} better than what's in your ${slot} slot`;
  const later = left.slice(left.indexOf(next) + 1);
  const dungeon = [next, ...later].filter((step) => step.instanceId !== null).length;
  const length = later.length === 0 ? "1 quest to go" : `${later.length + 1} quests to go`;
  const rewardIcon: AdviceIcon = { kind: "item", itemId: item.id };
  const flag: AdviceFlag = {
    id: `quest:${final.questId}`,
    kind: "quest-gear",
    group: "quests",
    icon: rewardIcon,
    title: `${active ? "Finish" : "Pick up"} "${next.title}" for ${item.name}`,
    why: `It leads to ${item.name}, ${preBis ? "a pre-raid BiS item, " : ""}${worth}. ${length}${dungeon > 0 ? `, ${dungeon} needing a dungeon group` : ""}.`,
    gets: { label: "You get", itemId: item.id, name: item.name, item },
    replaces: replacesFor(input, item, over, slotLabel),
    steps: [
      ...questStepLines(next, active, rewardIcon),
      ...later.map((step) => laterQuestLine(step, rewardIcon)),
      { text: `When you hand in "${final.title}", take`, refs: [{ kind: "item", id: item.id, name: item.name }] },
    ],
    unconfirmed: [
      ...(lead.proof.provenance === PROVENANCE.classic
        ? [`Blizzard's Forever data doesn't list ${item.name} as a reward of "${final.title}". That comes from Classic.`]
        : []),
      PRE_BIS_PROOF.questSteps.detail,
      ...requirementLines(lead, next),
    ],
    evidence: [
      active ? "It's in your quest log as of your last log out." : "It isn't in your log or your turned-in quests.",
      later.length === 0 ? "This quest gives the reward." : `The reward comes from "${final.title}".`,
      ...(lead.proof.provenance === PROVENANCE.classic ? [] : ["Forever's data lists this reward."]),
    ],
    links: [
      { label: next.title, to: `/wow-forever/quests/${next.questId}` },
      { label: item.name, to: `/wow-forever/items/${item.id}` },
    ],
    sources: ["character"],
    value: gain,
    first: preBis,
    proof: lead.proof,
  };
  const quest: AdviceRef = { kind: "quest", id: final.questId, name: final.title, icon: rewardIcon };
  const reward: AdviceRef = { kind: "item", id: item.id, name: item.name };
  return { slot: slotLabel, active, raid: needsRaid(lead, left), sideUnknown: sideUnknown(lead), itemId: item.id, line: worth, quest, reward, flag };
}

/** The best few of each slot's quests, plus any already in the log. */
function perSlot(found: readonly SlotFlag[]): AdviceFlag[] {
  const shown = new Map<string, number>();
  return [...found]
    .sort((a, b) => Number(b.active) - Number(a.active) || Number(better(b.flag, a.flag)) - Number(better(a.flag, b.flag)))
    .flatMap(({ slot, active, flag }) => {
      const count = shown.get(slot) ?? 0;
      if (!active && count >= QUEST_FLAGS_PER_SLOT) return [];
      shown.set(slot, count + 1);
      return [flag];
    });
}

/** Two raid chains can share a next step: its link is listed once. */
function uniqueLinks(links: readonly AdviceLink[]): AdviceLink[] {
  return links.filter((link, index) => links.findIndex((other) => other.to === link.to) === index);
}

/** Raid quests you haven't started, together: they need raiding, so they don't crowd out what you can do now. */
function raidSummary(found: readonly SlotFlag[]): AdviceFlag[] {
  if (found.length === 0) return [];
  const sorted = [...found].sort((a, b) => (b.flag.value ?? 0) - (a.flag.value ?? 0));
  const listed = sorted.slice(0, RAID_QUESTS_LISTED);
  return [
    {
      id: "quests:raid",
      kind: "quest-gear",
      group: "quests",
      icon: { kind: "item", itemId: listed[0].itemId },
      title: `${found.length} raid quest${found.length === 1 ? "" : "s"} also reward${found.length === 1 ? "s" : ""} upgrades`,
      why: "These need raiding, and raids may not be open in Forever yet.",
      steps: [{ text: "Open a quest below to see what it asks for." }],
      more: {
        title: "The quests and their rewards",
        lines: [
          ...listed.map((f) => ({ text: f.sideUnknown ? `${f.line}, faction not known` : f.line, refs: [f.quest, f.reward] })),
          ...(found.length > listed.length ? [{ text: `and ${found.length - listed.length} more.` }] : []),
        ],
      },
      evidence: ["None is in your quest log or your turned-in quests."],
      links: uniqueLinks(listed.slice(0, QUEST_FLAGS_PER_SLOT).flatMap((f) => f.flag.links.slice(0, 1))),
      sources: ["character"],
      value: -1,
    },
  ];
}

/** Pre-raid first, then the bigger gain, then the shorter way. */
function better(a: AdviceFlag, b: AdviceFlag): boolean {
  if (a.first !== b.first) return a.first === true;
  return (a.value ?? 0) > (b.value ?? 0);
}

export function questFlags(input: AdvisorInput): CheckResult {
  const { quests, completed, settings } = input;
  if (!quests) return { flags: [], unknowns: [{ id: "quests", title: "Quests worth doing", reason: "Blizzard didn't send your quest log." }] };
  const inLog = new Map(quests.map((q) => [q.id, q.name]));
  const logIds = new Set(inLog.keys());
  const planIds = planItemIds(input);
  // One flag a quest: its best reward (you only get one of the choices).
  const byQuest = new Map<string, SlotFlag>();
  for (const lead of input.questLeads) {
    const found = leadFlag(input, lead, logIds, planIds);
    const current = found ? byQuest.get(found.flag.id) : undefined;
    if (found && (!current || better(found.flag, current.flag))) byQuest.set(found.flag.id, found);
  }
  const found = [...byQuest.values()];
  const later = found.filter((f) => f.raid && !f.active);
  const shown = [...perSlot(found.filter((f) => !later.includes(f))), ...raidSummary(later)];
  const flags = new Map(shown.map((flag) => [flag.id, flag]));
  for (const { questId, reward } of VALUABLE_QUESTS[settings.classId] ?? []) {
    const name = inLog.get(questId);
    if (!name) continue;
    const step = input.questDetails.get(questId)?.step;
    const icon: AdviceIcon = { kind: "spell", spell: VALUABLE_SPELLS[questId] };
    flags.set(`quest:${questId}`, {
      icon,
      steps: step ? questStepLines(step, true, icon) : [{ text: "Its steps aren't in our data.", refs: [{ kind: "quest", id: questId, name, icon }] }],
      unconfirmed: [PRE_BIS_PROOF.questSteps.detail],
      id: `quest:${questId}`,
      kind: "quest",
      group: "quests",
      title: `Finish "${name}"`,
      why: `It's in your log and leads to ${reward}.`,
      evidence: ["In your quest log as of your last log out."],
      links: [{ label: name, to: `/wow-forever/quests/${questId}` }],
      sources: ["character"],
      value: null,
      first: true,
    });
  }
  const unknowns = completed
    ? []
    : [{ id: "quests:completed", title: "New quests to pick up", reason: "Blizzard didn't send your turned-in quests, so only your log was checked." }];
  return { flags: [...flags.values()], unknowns };
}
