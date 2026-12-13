/** Known recipes and cooldown readings out of the MGA Professions addon's SavedVariables. Pure. */
import { asRecord } from "./luaShapes";
import type { AdvisorCraftingLog } from "../../types/advisor/advisorCraftingLog";
import type { CooldownReading } from "../../types/advisor/cooldownReading";
import type { LuaData } from "../../types/advisor/luaData";

export function readCraftingLog(file: Record<string, LuaData>, savedAt: number): AdvisorCraftingLog {
  const settings = asRecord(file.MGAProfessionsSettings);
  const known = Object.entries(asRecord(settings.known)).flatMap(([spell, yes]) => (yes === true ? [Number(spell)] : []));
  const cooldowns: AdvisorCraftingLog["cooldowns"] = {};
  for (const character of Object.values(asRecord(settings.cooldowns))) {
    const { name, spells } = asRecord(character);
    if (typeof name !== "string") continue;
    const readings: Record<string, CooldownReading> = {};
    for (const [spell, reading] of Object.entries(asRecord(spells))) {
      const { readyAt, seenAt } = asRecord(reading);
      if (typeof readyAt === "number" && typeof seenAt === "number") readings[spell] = { readyAt, seenAt };
    }
    cooldowns[name.toLowerCase()] = readings;
  }
  return { savedAt, known, cooldowns };
}
