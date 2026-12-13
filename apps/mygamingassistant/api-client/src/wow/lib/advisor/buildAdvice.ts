/** Every check's flags, ranked: pre-raid and free things first, then the biggest gold or gear gain. Pure. */
import { cooldownFlags } from "./cooldownFlags";
import { enchantFlags } from "./enchantFlags";
import { gearFlags } from "./gearFlags";
import { materialFlags } from "./materialFlags";
import { questFlags } from "./questFlags";
import { recipeFlags } from "./recipeFlags";
import { reputationFlags } from "./reputationFlags";
import { skillFlags } from "./skillFlags";
import type { Advice } from "../../types/advisor/advice";
import type { AdvisorInput } from "../../types/advisor/advisorInput";

const CHECKS = [cooldownFlags, materialFlags, questFlags, gearFlags, recipeFlags, enchantFlags, reputationFlags, skillFlags];

export function buildAdvice(input: AdvisorInput): Advice {
  const results = CHECKS.map((check) => check(input));
  return {
    flags: results
      .flatMap((r) => r.flags)
      .sort((a, b) => Number(b.first ?? false) - Number(a.first ?? false) || (b.value ?? 0) - (a.value ?? 0)),
    unknowns: results.flatMap((r) => r.unknowns),
  };
}
