/** Better gear the character owns but isn't wearing, and pre-raid picks it could still get. Pure. */
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { RATING_CONVERSIONS } from "../../data/combatRatings";
import { isPreRaidWay } from "../preBis/itemWays";
import { replacesFor } from "./replacesFor";
import { wayLines } from "./wayLines";
import { whereText } from "./characterFacts";
import { planItemIds, upgradeFrom, usableGroup, weaponGroupSkipped, wornIn } from "./wornGear";
import type { InventoryEntry } from "../../types/advisor/inventoryEntry";
import type { ClientItem } from "../../types/clientItem";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { WornPiece } from "../../types/advisor/wornPiece";
import type { PreBisChoice } from "../../types/preBis/preBisChoice";
import type { PreBisSlot } from "../../types/preBis/preBisSlot";
import type { GearSlotGroup } from "../../types/gearSlotGroup";

const points = (score: number) => Math.round(score * 10) / 10;

function groupOf(slotLabel: string): GearSlotGroup | undefined {
  const label = slotLabel.replace(/ [12]$/, "");
  return GEAR_SLOT_GROUPS.find((g) => g.label === label);
}

function wornScore(piece: WornPiece): string[] {
  return piece.worn && piece.score !== null ? [`${piece.worn.name} scores ${points(piece.score)}.`] : [];
}

const owned = (itemId: number, name: string): AdviceLine["refs"] => [{ kind: "item", id: itemId, name }];

/** The slot's picks, each against the worn piece it would replace (rings and trinkets: best pick over the weakest). */
function pickTargets(input: AdvisorInput): { slot: PreBisSlot; pick: PreBisChoice; over: WornPiece }[] {
  const seen = new Map<string, number>();
  return input.plan.slots.flatMap((slot) => {
    const group = groupOf(slot.label);
    const { pick } = slot;
    if (!group || !pick || weaponGroupSkipped(input, group.id)) return [];
    const worn = wornIn(input, group.id);
    // Already wearing this pick (in either ring or trinket slot): nothing to do.
    if (worn.some((w) => w.worn?.item_id === pick.ranked.item.id)) return [];
    const index = seen.get(group.id) ?? 0;
    seen.set(group.id, index + 1);
    const over = worn[index];
    return over ? [{ slot, pick, over }] : [];
  });
}

/** A pre-raid list item in storage that the score can't set against what's worn: the player has to look. */
function compareFlag(input: AdvisorInput, item: ClientItem, entry: InventoryEntry): AdviceFlag[] {
  const where = usableGroup(input, item);
  if (!where || where.over.score !== null || !where.over.worn) return [];
  const worn = where.over.worn.name;
  return [{
    id: `owned:${item.id}`,
    kind: "gear-owned",
    group: "power",
    icon: { kind: "item", itemId: item.id },
    gets: { label: "You have", itemId: item.id, name: item.name, item },
    replaces: replacesFor(input, item, where.over, where.label),
    title: `Compare ${item.name} with your ${worn} (${where.label})`,
    why: `${item.name} is on your pre-raid list and you already own it. ${worn} isn't in our item data, so which is better isn't known.`,
    evidence: [],
    steps: [{ text: `${whereText(entry)}. Take out and compare the two tooltips in game`, refs: owned(item.id, item.name) }],
    links: [{ label: item.name, to: `/wow-forever/items/${item.id}` }],
    sources: ["character", "bags"],
    value: 0,
    first: true,
  }];
}

/** Stored gear carrying a rating the score doesn't weigh, so "not flagged" doesn't mean "not better". */
function unjudged(input: AdvisorInput, flagged: ReadonlySet<number>): string[] {
  return Object.entries(input.bags?.items ?? {}).flatMap(([id, entry]) => {
    const item = input.items.get(Number(id));
    if (!item || flagged.has(item.id) || entry.bags + entry.bank + entry.mail === 0 || !usableGroup(input, item)) return [];
    const unscored = Object.keys(item.stats).some(
      (stat) => stat.endsWith("_rating") && !(stat in RATING_CONVERSIONS) && !(stat in input.weights.stats),
    );
    return unscored ? [item.name] : [];
  });
}

function ownedFlags(input: AdvisorInput): AdviceFlag[] {
  const { bags } = input;
  if (!bags) return [];
  const planIds = planItemIds(input);
  return Object.entries(bags.items).flatMap(([id, entry]): AdviceFlag[] => {
    const item = input.items.get(Number(id));
    if (!item || entry.bags + entry.bank + entry.mail === 0) return [];
    const upgrade = upgradeFrom(input, item, planIds);
    if (!upgrade) return planIds.has(item.id) ? compareFlag(input, item, entry) : [];
    const { gain, over, slotLabel } = upgrade;
    return [{
      id: `owned:${item.id}`,
      kind: "gear-owned",
      group: "power",
      icon: { kind: "item", itemId: item.id },
      gets: { label: "You have", itemId: item.id, name: item.name, item },
      replaces: replacesFor(input, item, over, slotLabel),
      title: `Put on ${item.name} (${slotLabel})`,
      why: gain > 0 ? `It scores ${gain} higher than what's in that slot, and you already own it.` : "It's on your pre-raid list and you already own it.",
      steps: [{ text: `${whereText(entry)}. ${entry.bags > 0 ? "Right-click it in your bags" : "Take it out of the bank or mail and equip it"}`, refs: owned(item.id, item.name) }],
      evidence: wornScore(over),
      links: [{ label: item.name, to: `/wow-forever/items/${item.id}` }],
      sources: ["character", "bags"],
      value: Math.max(gain, 0),
      // Free: you have it already.
      first: true,
    }];
  });
}

export function gearFlags(input: AdvisorInput): CheckResult {
  const result: CheckResult = { flags: ownedFlags(input), unknowns: [] };
  const held = new Set(result.flags.map((f) => Number(f.id.split(":")[1])));
  const unscored = new Set<string>();
  for (const { slot, pick, over } of pickTargets(input)) {
    const itemId = pick.ranked.item.id;
    if (over.score === null) {
      unscored.add(over.worn?.name ?? slot.label);
      continue;
    }
    const gain = pick.ranked.score - over.score;
    if (gain <= 0 || held.has(itemId)) continue;
    const way = pick.ways.find(isPreRaidWay);
    const how = way ? wayLines(input, way, itemId) : { steps: [{ text: "No way to get it is known yet." }], unconfirmed: [] };
    result.flags.push({
      id: `gap:${slot.label}`,
      kind: "gear-gap",
      group: "power",
      icon: { kind: "item", itemId },
      gets: { label: "You get", itemId, name: pick.ranked.item.name, item: pick.ranked.item },
      replaces: replacesFor(input, pick.ranked.item, over, slot.label),
      unconfirmed: how.unconfirmed,
      title: `${slot.label}: get ${pick.ranked.item.name}`,
      why: `You don't have your pre-raid item here yet: it scores ${points(gain)} higher than what's in the slot.`,
      steps: [...how.steps, ...(input.bags ? [] : [{ text: "Add your Syndicator file to check you don't already own it." }])],
      evidence: [...wornScore(over), `${pick.ranked.item.name} scores ${points(pick.ranked.score)}.`],
      links: [
        { label: pick.ranked.item.name, to: `/wow-forever/items/${itemId}` },
        { label: "Pre-raid BiS plan", to: "/wow-forever/pre-bis" },
      ],
      sources: ["character"],
      value: points(gain),
    });
  }
  if (unscored.size > 0) {
    result.unknowns.push({ id: "gear:unscored", title: "Some slots couldn't be compared", reason: `Stats aren't in our item data for: ${[...unscored].join(", ")}.` });
  }
  const unweighed = unjudged(input, held);
  if (unweighed.length > 0) {
    result.unknowns.push({ id: "gear:ratings", title: "Stored gear the score can't fully judge", reason: `It doesn't weigh their expertise or defense rating, so compare in game: ${unweighed.join(", ")}.` });
  }
  if (!input.bags) {
    result.unknowns.push({ id: "gear:owned", title: "Better gear you already own", reason: "Blizzard doesn't publish bags or bank. Add your Syndicator file." });
  }
  return result;
}
