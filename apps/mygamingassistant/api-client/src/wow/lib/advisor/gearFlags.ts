/** Better gear the character owns but isn't wearing, and pre-raid picks it could still get. Pure. */
import { RATING_CONVERSIONS } from "../../data/combatRatings";
import { isPreRaidWay } from "../preBis/itemWays";
import { pickTargets } from "../preBis/pickTargets";
import { replacesFor } from "./replacesFor";
import { wayLines } from "./wayLines";
import { whereText } from "./characterFacts";
import { noBetterThanWorn, planItemIds, upgradeFrom, usableGroup } from "./wornGear";
import type { InventoryEntry } from "../../types/advisor/inventoryEntry";
import type { ClientItem } from "../../types/clientItem";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { WornPiece } from "../../types/advisor/wornPiece";

const points = (score: number) => Math.round(score * 10) / 10;

function wornScore(piece: WornPiece): string[] {
  return piece.worn && piece.score !== null ? [`${piece.worn.name} scores ${points(piece.score)}.`] : [];
}

const owned = (itemId: number, name: string): AdviceLine["refs"] => [{ kind: "item", id: itemId, name }];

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
    why: `${item.name} is on your pre-raid list and you already own it. ${worn} has stats our item data doesn't give, so which is better isn't known.`,
    evidence: [],
    steps: [{ text: `${whereText(entry)}. Take out and compare the two tooltips in game`, refs: owned(item.id, item.name) }],
    links: [{ label: item.name, to: `/wow-forever/items/${item.id}` }],
    sources: ["character", "bags"],
    value: 0,
    first: true,
  }];
}

/** Pre-raid items left out for not beating what's worn on stats, though they have an effect that might. */
function unjudgedEffects(input: AdvisorInput, planIds: ReadonlySet<number>): string[] {
  const worn = new Set(input.character.items.map((i) => i.item_id));
  return [...planIds].flatMap((id) => {
    if (worn.has(id)) return [];
    const item = input.items.get(id);
    return item && input.unscoredEffects.has(id) && noBetterThanWorn(input, item) ? [item.name] : [];
  });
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
      why: `It scores ${gain} higher than what's in that slot, and you already own it.`,
      steps: [{ text: `${whereText(entry)}. ${entry.bags > 0 ? "Right-click it in your bags" : "Take it out of the bank or mail and equip it"}`, refs: owned(item.id, item.name) }],
      evidence: wornScore(over),
      links: [{ label: item.name, to: `/wow-forever/items/${item.id}` }],
      sources: ["character", "bags"],
      value: gain,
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
      // The plan's copy already has its Equip stats added; the comparison adds them itself.
      replaces: replacesFor(input, input.items.get(itemId) ?? pick.ranked.item, over, slot.label),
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
    result.unknowns.push({ id: "gear:unscored", title: "Some slots couldn't be compared", reason: `Our item data doesn't give all the stats of: ${[...unscored].join(", ")}.` });
  }
  const unweighed = unjudged(input, held);
  if (unweighed.length > 0) {
    result.unknowns.push({ id: "gear:ratings", title: "Stored gear the score can't fully judge", reason: `It doesn't weigh their expertise or defense rating, so compare in game: ${unweighed.join(", ")}.` });
  }
  const effects = unjudgedEffects(input, planItemIds(input));
  if (effects.length > 0) {
    result.unknowns.push({
      id: "gear:effects",
      title: "Pre-raid items the score can't fully judge",
      reason: `Not suggested: their stats don't beat what you wear, but the score doesn't count their effects. Compare in game if you want one: ${effects.join(", ")}.`,
    });
  }
  if (!input.bags) {
    result.unknowns.push({ id: "gear:owned", title: "Better gear you already own", reason: "Blizzard doesn't publish bags or bank. Add your Syndicator file." });
  }
  return result;
}
