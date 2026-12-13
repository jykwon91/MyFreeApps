/** Unbound crafting materials sitting unused that sell. Pure. */
import { MIN_PRODUCT_LISTINGS } from "../../data/auctionHouse/reagentDemandRules";
import { IDLE_MATERIALS_LISTED, IDLE_MATERIALS_MIN_COPPER } from "../../data/advisor/advisorConfig";
import { formatMoney } from "../../gold/goldFarms";
import { knownRecipeNames, knownSpells } from "./characterFacts";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";

/** Item ids the character has a use for: reagents of recipes it knows, and what its quests ask for. */
function wanted(input: AdvisorInput): ReadonlySet<number> {
  const spells = knownSpells(input);
  const names = knownRecipeNames(input.character);
  const known = input.recipeBook.filter((r) => spells.has(Number(r.key.split(":")[1])) || names.has(r.name.toLowerCase()));
  return new Set([
    ...known.flatMap((r) => r.reagents.map((reagent) => reagent.id)),
    ...[...input.questDetails.values()].flatMap((q) => q.needs),
  ]);
}

export function materialFlags(input: AdvisorInput): CheckResult {
  const result: CheckResult = { flags: [], unknowns: [] };
  const { bags, prices, cut, character, quests } = input;
  if (!bags || !prices || !character.professions || !quests) {
    const missing = [
      ...(bags ? [] : ["your Syndicator file"]),
      ...(prices ? [] : ["auction prices"]),
      ...(character.professions ? [] : ["your known recipes"]),
      ...(quests ? [] : ["your quest log"]),
    ];
    result.unknowns.push({ id: "materials", title: "Materials you could sell", reason: `Needs ${missing.join(", ")}.` });
    return result;
  }
  const materials = new Set(input.recipeBook.flatMap((r) => r.reagents.map((reagent) => reagent.id)));
  const keep = wanted(input);
  const idle = Object.entries(bags.items)
    .flatMap(([id, entry]) => {
      const itemId = Number(id);
      const price = prices.byId.get(itemId);
      if (!materials.has(itemId) || keep.has(itemId) || entry.unbound === 0 || !price || price.listings < MIN_PRODUCT_LISTINGS) return [];
      return [{ id: itemId, name: price.name, count: entry.unbound, value: Math.floor(price.marketValue * entry.unbound * (1 - cut)) }];
    })
    .sort((a, b) => b.value - a.value);
  const total = idle.reduce((sum, m) => sum + m.value, 0);
  if (total < IDLE_MATERIALS_MIN_COPPER) return result;
  const rest = idle.length - IDLE_MATERIALS_LISTED;
  result.flags.push({
    id: "materials",
    kind: "materials",
    group: "gold",
    icon: { kind: "item", itemId: idle[0].id },
    title: "Sell materials you aren't using",
    why: `About ${formatMoney(total)} after the auction cut, from ${idle.length} kind${idle.length === 1 ? "" : "s"} of material.`,
    steps: [
      {
        text: "List these on the auction house",
        refs: idle.slice(0, IDLE_MATERIALS_LISTED).map((m) => ({ kind: "item" as const, id: m.id, name: m.name, count: m.count, note: formatMoney(m.value) })),
      },
      ...(rest > 0 ? [{ text: `and ${rest} more.` }] : []),
      { text: "Keep anything you plan to level a profession with." },
    ],
    evidence: ["Reagents of recipes you know and items your quests ask for are left out."],
    links: [{ label: "Auction house prices", to: "/wow-forever/auction-house" }],
    sources: ["bags", "prices", "character"],
    value: total,
  });
  return result;
}
