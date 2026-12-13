/** Crafts on a cooldown that sell for more than their materials. Pure. */
import { formatMoney } from "../../gold/goldFarms";
import { professionLabel } from "../itemPages/craftedText";
import { craftProfit } from "./craftProfit";
import { materialLines } from "./materialLines";
import { recipeHow } from "./recipeHow";
import { knownSpells, ownedCount, professionOf } from "./characterFacts";
import type { AdviceFlag } from "../../types/advisor/adviceFlag";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { CooldownCraft } from "../../types/advisor/cooldownCraft";
import type { CraftProfit } from "../../types/advisor/craftProfit";
import type { CraftedBy } from "../../types/itemPages/craftedBy";

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** "23 hours", "4 days". */
export function cooldownText(ms: number): string {
  const hours = Math.round(ms / MS_PER_HOUR);
  return hours >= 48 ? `${(hours / 24).toFixed(1).replace(/\.0$/, "")} days` : `${hours} hour${hours === 1 ? "" : "s"}`;
}

function readiness({ character, log, now }: AdvisorInput, craft: CooldownCraft): string {
  const first = character.name.toLowerCase();
  const full = `${character.name} ${character.surname}`.trim().toLowerCase();
  const reading = (log?.cooldowns[full] ?? log?.cooldowns[first])?.[String(craft.spell)];
  if (!reading) return "Whether the cooldown is ready isn't known (Blizzard doesn't publish it).";
  const left = reading.readyAt * 1000 - now;
  if (left <= 0) return "The addon's last reading says the cooldown has run out.";
  return `On cooldown for about ${cooldownText(Math.max(left, MS_PER_HOUR))} more, going by the addon's last reading.`;
}

function learnSteps(input: AdvisorInput, craft: CooldownCraft) {
  const recipe = input.recipeBook.find((r) => r.key === `${craft.profession}:${craft.spell}`);
  return recipe ? recipeHow(input, recipe, craft.spell) : [{ text: "How to learn it isn't in our data." }];
}

function flagFor(input: AdvisorInput, craft: CooldownCraft, known: boolean, { profit, sale, cost }: CraftProfit): AdviceFlag {
  const label = professionLabel(craft.profession as CraftedBy["profession"]);
  const stock = [...craft.reagents, craft.creates].flatMap((item) => {
    const count = ownedCount(input, item.id);
    return count === null ? [] : [`You have ${count} ${item.name}.`];
  });
  const materials = craft.reagents.map((r) => `${r.count}x ${r.name}`).join(" + ");
  return {
    id: `cooldown:${craft.spell}`,
    kind: "cooldown",
    group: "gold",
    icon: { kind: "item", itemId: craft.creates.id },
    gets: { label: "You make", itemId: craft.creates.id, name: craft.creates.name, item: input.items.get(craft.creates.id) },
    title: known ? `Make ${craft.creates.name} and sell it` : `Learn ${craft.name}, then sell ${craft.creates.name}`,
    why: `About ${formatMoney(profit)} profit each time, once every ${cooldownText(craft.cooldownMs)}.`,
    evidence: [
      `${craft.creates.name} brings in ${formatMoney(sale)} after the auction cut; ${materials} costs ${formatMoney(cost)}.`,
      ...stock,
      known ? `You know the recipe (${label}).` : `It isn't in your known ${label} recipes.`,
    ],
    steps: [
      ...(known ? [] : learnSteps(input, craft)),
      craft.item
        ? { text: "Use this, with the materials below", refs: [{ kind: "item" as const, id: craft.item.id, name: craft.item.name }] }
        : { text: `Craft it in your ${label} window` },
      ...materialLines(input, craft.reagents),
      ...(craft.focus ? [{ text: `You have to be standing by a ${craft.focus}.` }] : []),
      { text: readiness(input, craft) },
      ...(craft.shared === null ? [] : [{ text: "It shares its cooldown with other transmutes: make whichever pays most." }]),
    ],
    links: [{ label: `${craft.creates.name} prices`, to: `/wow-forever/items/${craft.creates.id}` }],
    sources: input.bags ? ["character", "prices", "bags"] : ["character", "prices"],
    // Per day, so a short cooldown isn't ranked as if it were worth one craft.
    value: Math.floor((profit * MS_PER_DAY) / Math.max(craft.cooldownMs, MS_PER_DAY)),
  };
}

export function cooldownFlags(input: AdvisorInput): CheckResult {
  const result: CheckResult = { flags: [], unknowns: [] };
  const known = knownSpells(input);
  for (const craft of input.cooldowns) {
    const profession = professionOf(input.character, craft.profession);
    if (!profession || profession.skill < craft.skill) continue;
    // Item crafts need the item itself; without the bags there is no telling.
    if (craft.item && !ownedCount(input, craft.item.id)) continue;
    const has = known.has(craft.spell) || craft.item !== null;
    const profit = craftProfit(input, craft.creates, craft.reagents);
    if (typeof profit === "string") {
      if (has) result.unknowns.push({ id: `cooldown:${craft.spell}`, title: `${craft.name}: is it worth making?`, reason: `Can't say: ${profit}.` });
      continue;
    }
    if (profit.profit > 0) result.flags.push(flagFor(input, craft, has, profit));
  }
  return result;
}
