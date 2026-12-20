import { findClass, findSpec, type WowClassId } from "../data/classes";
import type { FoodActivity } from "./foodActivities";
import type { FoodPick } from "./rankFoods";
import type { FoodBuff, FoodFocus, FoodKind, FoodRecord, FoodRestore } from "../types/food";

/** "+25 Strength, +10 Stamina" / "+15% movement speed in Westfall". */
export function describeBuff(buff: FoodBuff): string {
  const parts = buff.parts.map((p) => `+${p.amount}${p.percent ? "%" : ""} ${p.label}`).join(", ");
  return buff.zone ? `${parts} in ${buff.zone}` : parts;
}

export function describeRestore(restore: FoodRestore, what: "health" | "mana"): string {
  return `${restore.amount.toLocaleString()} ${what} over ${restore.seconds} sec`;
}

/** "Heals 1,392 over 30 sec" — or the mana a drink gives back. */
export function describeRestores(food: FoodRecord): string | null {
  if (food.heal) return `Heals ${describeRestore(food.heal, "health")}`;
  if (food.mana) return `Restores ${describeRestore(food.mana, "mana")}`;
  return null;
}

/** One line on why this is the pick. */
export function whyLine(pick: FoodPick, activity: FoodActivity, who: string): string {
  const { food } = pick;
  const buff = food.buff ? describeBuff(food.buff) : "";
  if (activity === "healing" && food.heal) return `Heals the most of what you can eat: ${describeRestore(food.heal, "health")}.`;
  if (activity === "fishing") return `The most Fishing skill you can eat: ${buff}.`;
  const kindNote = food.kind === "feast" ? " Set it out for the whole group." : "";
  return `${buff} for ${food.buff?.duration ?? "15 min"} — worth the most to ${who}.${kindNote}`;
}

/** "Needs a recipe · Cooking 225" / "Trainer · Cooking 50" / "Trainer". */
export function learnLabel(pick: FoodPick): string {
  const source = pick.food.learn.source === "recipe" ? "Needs a recipe" : "Trainer";
  return pick.skillNeeded === null ? source : `${source} · Cooking ${pick.skillNeeded}`;
}

/** "a level 35 Fury Warrior" / "a level 35 Warrior". */
export function describeWho(who: { classId: WowClassId; specId: string }, level: number): string {
  const cls = findClass(who.classId)?.name ?? "";
  const spec = findSpec(who.classId, who.specId)?.name;
  return spec ? `a level ${level} ${spec} ${cls}` : `a level ${level} ${cls}`;
}

/** What the food does, in the terms this activity ranks it by: its heal for "just healing", else its buff (a heal when it has none). */
export function foodEffect(pick: FoodPick, activity: FoodActivity): string {
  const { food } = pick;
  if (activity === "healing" && food.heal) return describeRestore(food.heal, "health");
  if (food.buff) return describeBuff(food.buff);
  return food.heal ? describeRestore(food.heal, "health") : "";
}

export const FOOD_KIND_LABEL: Record<FoodKind, string> = { food: "Food", drink: "Drink", feast: "Feast", other: "Novelty" };

/** The kind worth a tag beside a pick: a drink or a feast. A plain food needs none. */
export function pickKindLabel(kind: FoodKind): string | null {
  return kind === "drink" || kind === "feast" ? FOOD_KIND_LABEL[kind] : null;
}

const WHERE_TO_COOK: Record<FoodFocus | "none", string> = {
  "Cooking Fire":
    "Next to a cooking fire. In Forever the Stormwind and Orgrimmar city fires no longer count; outside a capital, place a Basic Campfire (Cooking teaches it).",
  "Iron Oven": "At an Iron Oven — new in Forever. Where the ovens are isn't published yet.",
  none: "Anywhere — no fire needed.",
};

/** What the Forever client says each recipe must be cooked at. */
export function cookingSpotText(focus: FoodFocus | null): string {
  return WHERE_TO_COOK[focus ?? "none"];
}

/** "You have 60 — 15 to go." */
export function cookingSkillGap(cookingSkill: number, learnAt: number | null): string {
  if (learnAt !== null && cookingSkill < learnAt) return `You have ${cookingSkill} — ${learnAt - cookingSkill} to go.`;
  return `You have ${cookingSkill}.`;
}
