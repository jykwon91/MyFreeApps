/** Worn pieces with no permanent enchant that have one worth getting. Pure. */
import { formatMoney } from "../../gold/goldFarms";
import { ENCHANT_PICKS } from "../../data/preBis/preBisEnchants";
import { enchantScore } from "../preBis/preBisEnchantSlots";
import { knownSpells } from "./characterFacts";
import { wornPiece } from "./wornGear";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CheckResult } from "../../types/advisor/checkResult";
import type { PreBisEnchant } from "../../types/preBis/preBisEnchant";

/** The plan's enchant slot → the sheet slot, and whether the worn piece takes it. */
const SHEET_SLOT: Readonly<Record<string, { slot: string; fits: (itemType: string | null, itemSlot: string) => boolean }>> = {
  Neck: { slot: "NECK", fits: () => true },
  Back: { slot: "BACK", fits: () => true },
  Chest: { slot: "CHEST", fits: () => true },
  Wrist: { slot: "WRIST", fits: () => true },
  Hands: { slot: "HANDS", fits: () => true },
  Feet: { slot: "FEET", fits: () => true },
  Shield: { slot: "OFF_HAND", fits: (type) => type === "Shield" },
  "One-hand weapon": { slot: "MAIN_HAND", fits: (_, slot) => slot !== "two_hand" },
  "Two-hand weapon": { slot: "MAIN_HAND", fits: (_, slot) => slot === "two_hand" },
};

function materialsLine(input: AdvisorInput, enchant: PreBisEnchant): string {
  const list = enchant.recipe.reagents.map((r) => `${r.count}x ${r.name}`).join(", ");
  let cost = 0;
  for (const reagent of enchant.recipe.reagents) {
    const price = input.prices?.byId.get(reagent.id);
    if (!price) return `Materials: ${list}.`;
    cost += price.marketValue * reagent.count;
  }
  return `Materials: ${list} (about ${formatMoney(cost)} on the auction house).`;
}

export function enchantFlags(input: AdvisorInput): CheckResult {
  const result: CheckResult = { flags: [], unknowns: [] };
  const known = knownSpells(input);
  let unreadable = false;
  for (const { slot, best, cheaper } of input.plan.enchants) {
    const where = SHEET_SLOT[slot];
    if (!where) continue;
    const piece = wornPiece(input, where.slot);
    if (!piece.worn || !piece.item || !where.fits(piece.item.itemType, piece.item.slot)) continue;
    const enchanted = piece.worn.permanently_enchanted;
    if (enchanted === undefined || enchanted === null) unreadable = true;
    if (enchanted !== false) continue;
    const pick = ENCHANT_PICKS.find((p) => p.spell === best.recipe.spell && p.slot === slot);
    const gain = Math.round((pick ? enchantScore(pick, input.weights) : best.score) * 10) / 10;
    result.flags.push({
      id: `enchant:${where.slot}`,
      kind: "enchant",
      group: "power",
      title: `Enchant your ${piece.worn.name}`,
      why: `It has no permanent enchant. ${best.recipe.name} is worth ${gain} score.`,
      evidence: [`Blizzard shows no permanent enchant on it (${slot}).`, ...(best.recipe.effect ? [best.recipe.effect] : [])],
      how: [
        known.has(best.recipe.spell) ? "You know this enchant: cast it from your Enchanting window." : "Ask an enchanter in trade chat or your guild and bring the materials.",
        materialsLine(input, best),
        ...(cheaper ? [`Cheaper: ${cheaper.recipe.name}.`] : []),
      ],
      links: [{ label: "All pre-raid enchants", to: "/wow-forever/pre-bis" }],
      sources: ["character", "prices"],
      value: gain,
    });
  }
  if (unreadable) {
    result.unknowns.push({ id: "enchant:unknown", title: "Some enchants couldn't be read", reason: "This saved copy of your character is older than the check. Look it up again later." });
  }
  return result;
}
