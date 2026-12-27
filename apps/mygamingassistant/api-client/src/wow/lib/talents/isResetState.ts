import type { TalentBuildSnapshot } from "../../types/talents/talentBuildSnapshot";
import { totalPoints } from "./talentRules";

/** Whether the calculator still stands where Reset left it at `level`: no points, no spend order, the same level. */
export function isResetState(read: TalentBuildSnapshot, level: number): boolean {
  return totalPoints(read.build) === 0 && read.level === level && (read.order?.length ?? 0) === 0;
}
