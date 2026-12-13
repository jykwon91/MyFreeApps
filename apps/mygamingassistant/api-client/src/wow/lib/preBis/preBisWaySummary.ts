import { isPreRaidWay } from "./itemWays";
import { professionLabel } from "../itemPages/craftedText";
import type { PreBisWay } from "../../types/preBis/preBisWay";

/** The most practical way in a few words, for a slot's one line. */
export function preBisWaySummary(ways: readonly PreBisWay[]): string {
  const way = ways.find(isPreRaidWay);
  if (!way) return "No way known yet";
  if (way.kind === "boss") return `${way.instance.name}: ${way.mob}`;
  if (way.kind === "quest") return `Quest: ${way.title}`;
  if (way.kind === "crafted") return `${professionLabel(way.craft.profession)} ${way.craft.skill}`;
  if (way.kind === "vendor") return `Sold by ${way.vendor}`;
  if (way.kind === "reputation") return `${way.faction}: ${way.rank}`;
  if (way.kind === "drop") return way.mob ? `Drops from ${way.mob}` : "Open-world drop";
  return `Found in ${way.names[0]}`;
}
