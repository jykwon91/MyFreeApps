import { formatPoints } from "./formatPoints";
import { talentCellValue } from "./talentCellLabel";
import { talentBlockMessage } from "./talentBlockMessage";
import type { TalentBlock } from "../../types/talents/talentBlock";
import type { TalentChange } from "../../types/talents/talentChange";
import type { TalentTree } from "../../types/talents/talentTree";

/** What is said after a change that went in: "Ignite, rank 3 of 5. 18 points left." */
export function talentChangeMessage(name: string, rank: number, max: number, pointsLeft: number): string {
  return `${name}, ${talentCellValue(rank, max).text}. ${formatPoints(pointsLeft)} left.`;
}

/** What is said when a change was refused, and why. */
export function talentRefusedMessage(change: TalentChange, block: TalentBlock, tree: TalentTree): string {
  const what = change === "add" ? "add a point" : "take a point out";
  return `Can't ${what}. ${talentBlockMessage(block, tree)}`;
}
