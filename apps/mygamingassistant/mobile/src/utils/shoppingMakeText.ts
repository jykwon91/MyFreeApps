import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";

/** "6 more Bolt of Linen Cloth (= 12 Linen Cloth, counted above)", or "4 Copper Bar (Mining 1) (= 4 Copper Ore, counted above)" for a smelt. */
export function shoppingMakeText(line: ShoppingLine): string {
  const smelts = line.smeltSkill !== undefined;
  const from = (line.makesFrom ?? []).map((reagent) => `${reagent.count} ${reagent.name}`).join(", ");
  return `${line.count} ${smelts ? "" : "more "}${line.name}${smelts ? ` (Mining ${line.smeltSkill})` : ""} (= ${from}, counted above)`;
}
