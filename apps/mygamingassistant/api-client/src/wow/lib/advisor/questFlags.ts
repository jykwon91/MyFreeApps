/**
 * Quests to finish or pick up: ones rewarding an item better than what's worn (pre-raid items first),
 * and class quests with a big reward. Pure.
 */
import { QUEST_FLAGS_PER_SLOT, RAID_GATED_QUESTS, RAID_QUESTS_LISTED, VALUABLE_QUESTS } from "../../data/advisor/advisorConfig";
import { PROVENANCE } from "../../types/provenance/provenance";
import { FACTION } from "../../types/worldMap";
import { meetsRequirements } from "./questEligibility";
import { lostSetBonuses, planItemIds, upgradeFrom } from "./wornGear";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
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

function whereText(step: QuestLeadStep): string {
  if (!step.giver) return `Who gives "${step.title}" isn't in our data.`;
  const { name, spot, insideDungeon } = step.giver;
  if (spot) return `Talk to ${name} in ${spot.zoneName} (${Math.round(spot.x)}, ${Math.round(spot.y)}) for "${step.title}".`;
  return `Get "${step.title}" from ${name}${insideDungeon ? ", inside the dungeon" : ""}.`;
}

function requirementLines(lead: QuestLead, next: QuestLeadStep): string[] {
  const { api } = lead;
  const lines: string[] = [];
  if (next.minLevel === 0) lines.push("The level it asks for isn't published.");
  if (!next.giver && api && api.faction === null) lines.push("Blizzard names no faction for it, so check it isn't the other side's.");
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
  /** "\"Armaments of War\" for Sandworm Skin Gloves". */
  line: string;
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
  const worth = gain > 0 ? `${gain} better than what's in your ${slot} slot` : `for your ${slot} slot`;
  const after = left.length - left.indexOf(next) - 1;
  const flag: AdviceFlag = {
    id: `quest:${final.questId}`,
    kind: "quest-gear",
    group: "quests",
    title: `${active ? "Finish" : "Pick up"} "${next.title}" for ${item.name}`,
    why: `It leads to ${item.name}, ${preBis ? "a pre-raid BiS item, " : ""}${worth}.`,
    evidence: [
      active ? "It's in your quest log as of your last log out." : "It isn't in your log or your turned-in quests.",
      after === 0 ? "This quest gives the reward." : `${after} more quest${after === 1 ? "" : "s"} after this one, ending with "${final.title}".`,
      lead.proof.provenance === PROVENANCE.classic
        ? "That this quest gives this item is Classic data only: Forever may differ."
        : "Forever's data lists this reward.",
      ...requirementLines(lead, next),
      ...lostSetBonuses(input, over, item.id),
    ],
    how: [active ? "The quest page has the steps, what to bring and where to go." : whereText(next)],
    links: [
      { label: next.title, to: `/wow-forever/quests/${next.questId}` },
      { label: item.name, to: `/wow-forever/items/${item.id}` },
    ],
    sources: ["character"],
    value: Math.max(gain, 0),
    first: preBis,
    proof: lead.proof,
  };
  const line = `"${final.title}" for ${item.name} (${worth})`;
  return { slot: slotLabel, active, raid: needsRaid(lead, left), line, flag };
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
      title: `${found.length} raid quest${found.length === 1 ? "" : "s"} also reward${found.length === 1 ? "s" : ""} upgrades`,
      why: "These need raiding, and raids may not be open in Forever yet.",
      evidence: [
        ...listed.map((f) => f.line),
        ...(found.length > listed.length ? [`and ${found.length - listed.length} more.`] : []),
        "None is in your quest log or your turned-in quests.",
      ],
      how: ["Each quest's page says what it asks for."],
      links: listed.slice(0, QUEST_FLAGS_PER_SLOT).flatMap((f) => f.flag.links.slice(0, 1)),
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
    flags.set(`quest:${questId}`, {
      id: `quest:${questId}`,
      kind: "quest",
      group: "quests",
      title: `Finish "${name}"`,
      why: `It's in your log and leads to ${reward}.`,
      evidence: ["In your quest log as of your last log out."],
      how: ["The quest page has the steps, what to bring and where to go."],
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
